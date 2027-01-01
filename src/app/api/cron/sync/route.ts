import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/auth";
import { runAggregationSync } from "@/lib/aggregator/sync";
import { getAutoSyncStatus } from "@/lib/aggregator/scheduler";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

async function handleCronSync(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "cron-sync",
    limit: 6,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(rl.retryAfterSeconds);
  }

  const summary = await runAggregationSync("cron-api");
  return NextResponse.json({
    ok: true,
    summary,
    autoSync: getAutoSyncStatus(),
  });
}

// Vercel Cron invokes GET with Authorization: Bearer <CRON_SECRET>
export async function GET(req: NextRequest) {
  return handleCronSync(req);
}

// External schedulers (GitHub Actions, Linux cron, Windows Task Scheduler) can POST
export async function POST(req: NextRequest) {
  return handleCronSync(req);
}
