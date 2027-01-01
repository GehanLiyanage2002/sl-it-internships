import { NextRequest, NextResponse } from "next/server";
import { classifyJobPosting } from "@/lib/aggregator/gemini";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";
import { aiExtractSchema, validateExternalUrl } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "ai-extract",
    limit: 15,
    windowMs: 5 * 60_000,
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

  const parsed = aiExtractSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid input for AI extraction.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const safeApplyUrl =
    parsed.data.applyUrl && validateExternalUrl(parsed.data.applyUrl).valid
      ? parsed.data.applyUrl
      : "https://example.lk/careers";

  const lines = parsed.data.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const guessedTitle = lines[0]?.slice(0, 100) || "Software Engineering Intern";
  const guessedCompany = lines[1]?.slice(0, 80) || "Sri Lanka Tech Company";

  const { result, usedGemini } = await classifyJobPosting({
    title: guessedTitle,
    company: guessedCompany,
    description: parsed.data.text,
    applyUrl: safeApplyUrl,
    sourcePlatform: "Community",
  });

  return NextResponse.json({
    usedGemini,
    extracted: result,
  });
}
