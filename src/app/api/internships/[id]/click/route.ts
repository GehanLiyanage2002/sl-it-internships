import { NextRequest, NextResponse } from "next/server";
import { incrementInternshipClicks } from "@/lib/db";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";
import { validateExternalUrl } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "click-track",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(rl.retryAfterSeconds);
  }

  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    return NextResponse.json({ error: "Invalid internship ID." }, { status: 400 });
  }

  const result = incrementInternshipClicks(id);
  if (!result) {
    return NextResponse.json({ error: "Internship not found." }, { status: 404 });
  }

  const safeUrl = validateExternalUrl(result.applyUrl);
  if (!safeUrl.valid) {
    return NextResponse.json({ error: "Unsafe redirect URL blocked." }, { status: 400 });
  }

  return NextResponse.json({
    applyUrl: safeUrl.url,
    clicks: result.clicks,
  });
}
