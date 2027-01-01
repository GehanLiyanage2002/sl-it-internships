import { NextRequest, NextResponse } from "next/server";
import { createSubmission } from "@/lib/db";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";
import { submissionSchema } from "@/lib/security";
import { isTrustedJobDomain, verifyJobLinkLive } from "@/lib/aggregator/verifier";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "submissions",
    limit: 12,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(rl.retryAfterSeconds);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = submissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  // Honeypot anti-spam trap: silently accept without writing to database
  if (parsed.data.website_hp && parsed.data.website_hp.trim().length > 0) {
    return NextResponse.json(
      {
        ok: true,
        message: "Submission received for review.",
      },
      { status: 202 }
    );
  }

  const { website_hp: _hp, ...cleanData } = parsed.data;
  void _hp;

  let trustedDomain = isTrustedJobDomain(cleanData.applyUrl);
  let lastVerifiedAt: string | null = null;
  let httpStatus: number | null = null;

  if (process.env.VERIFY_SUBMISSION_URLS !== "false") {
    const check = await verifyJobLinkLive(cleanData.applyUrl, { timeoutMs: 8_000 });
    if (!check.available && (check.httpStatus === 404 || check.httpStatus === 410 || check.expiredSignal)) {
      return NextResponse.json(
        {
          error: "The provided job link appears broken or expired. Please verify the URL.",
          fieldErrors: {
            applyUrl: [check.reason],
          },
        },
        { status: 400 }
      );
    }
    trustedDomain = check.trustedDomain;
    lastVerifiedAt = check.verifiedAt;
    httpStatus = check.httpStatus || null;
  }

  const { internship, duplicate } = createSubmission({
    ...cleanData,
    sourceUrl: cleanData.sourceUrl || cleanData.applyUrl,
    status: "pending",
    verified: false,
    trustedDomain,
    lastVerifiedAt,
    httpStatus,
  });

  if (duplicate) {
    return NextResponse.json(
      {
        ok: true,
        duplicate: true,
        id: internship.id,
        message: "This internship appears to already be in our system.",
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      duplicate: false,
      id: internship.id,
      status: internship.status,
      message:
        "Thank you! Your internship listing has been queued for admin verification before going live.",
    },
    { status: 201 }
  );
}
