import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { verifyAllActiveInternships } from "@/lib/aggregator/sync";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "admin-verify-links",
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(rl.retryAfterSeconds);
  }

  const report = await verifyAllActiveInternships();
  return NextResponse.json({ ok: true, report });
}
