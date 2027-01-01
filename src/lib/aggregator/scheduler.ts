import type { AutoSyncStatus } from "@/types/internship";
import { getLatestSyncLog } from "@/lib/db";
import { isSyncInProgress, runAggregationSync } from "@/lib/aggregator/sync";

const DEFAULT_INTERVAL_HOURS = 24;
const CHECK_POLL_MS = 15 * 60 * 1000; // Check every 15 minutes whether 24h has elapsed

let schedulerStarted = false;
let intervalTimer: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;

export function getSyncIntervalHours(): number {
  const parsed = Number(process.env.SYNC_INTERVAL_HOURS);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 168) {
    return Math.round(parsed);
  }
  return DEFAULT_INTERVAL_HOURS;
}

export function getSyncIntervalMs(): number {
  return getSyncIntervalHours() * 60 * 60 * 1000;
}

export function isAutoSyncEnabled(): boolean {
  return process.env.DISABLE_AUTO_SYNC !== "true";
}

/**
 * Determines whether a scheduled 24-hour sync is due based on the latest sync timestamp.
 */
export function isSyncDue(
  lastSyncFinishedAt: string | null | undefined,
  now = Date.now(),
  intervalMs = getSyncIntervalMs()
): boolean {
  if (!lastSyncFinishedAt) return true;
  const lastTime = Date.parse(lastSyncFinishedAt);
  if (!Number.isFinite(lastTime)) return true;
  return now - lastTime >= intervalMs;
}

export function getAutoSyncStatus(now = Date.now()): AutoSyncStatus {
  const intervalHours = getSyncIntervalHours();
  const intervalMs = intervalHours * 60 * 60 * 1000;
  const latest = getLatestSyncLog();

  let nextSyncMs = now + intervalMs;
  if (latest) {
    const lastMs = Date.parse(latest.finishedAt);
    if (Number.isFinite(lastMs)) {
      nextSyncMs = Math.max(now, lastMs + intervalMs);
    }
  } else {
    // First auto-sync runs shortly after startup when enabled
    nextSyncMs = now + 60_000;
  }

  return {
    enabled: isAutoSyncEnabled(),
    intervalHours,
    running: isSyncInProgress(),
    lastSyncAt: latest?.finishedAt ?? null,
    nextSyncAt: new Date(nextSyncMs).toISOString(),
    lastTriggerSource: latest?.triggerSource ?? null,
    lastInserted: latest?.totalInserted ?? 0,
  };
}

export async function runScheduledSyncIfDue(now = Date.now()): Promise<{
  ran: boolean;
  reason: string;
}> {
  if (!isAutoSyncEnabled()) {
    return { ran: false, reason: "Auto-sync disabled via DISABLE_AUTO_SYNC." };
  }
  if (isSyncInProgress()) {
    return { ran: false, reason: "Sync already in progress." };
  }

  const latest = getLatestSyncLog();
  if (!isSyncDue(latest?.finishedAt, now)) {
    return { ran: false, reason: "Synced within the last 24 hours." };
  }

  await runAggregationSync("scheduled-24h");
  return { ran: true, reason: "24-hour scheduled sync completed." };
}

/**
 * Starts the built-in 24-hour auto-sync loop once per Node.js server process.
 * Safe for self-hosted / local deployments; serverless deployments can also call
 * GET/POST /api/cron/sync via Vercel Cron or any external scheduler.
 */
export function startDailyAutoSyncScheduler(): void {
  if (schedulerStarted || !isAutoSyncEnabled()) return;
  if (process.env.NODE_ENV === "test" || process.env.VITEST === "true") return;

  schedulerStarted = true;

  // Run an initial check 30s after server boot so startup stays instant
  startupTimer = setTimeout(() => {
    void runScheduledSyncIfDue().catch(() => {
      // Logged inside sync_logs or handled gracefully offline
    });
  }, 30_000);
  startupTimer.unref?.();

  // Periodically check every 15 minutes if 24 hours have passed since the last sync
  intervalTimer = setInterval(() => {
    void runScheduledSyncIfDue().catch(() => {
      // Keep scheduler alive on transient network errors
    });
  }, CHECK_POLL_MS);
  intervalTimer.unref?.();
}

export function stopDailyAutoSyncScheduler(): void {
  if (startupTimer) clearTimeout(startupTimer);
  if (intervalTimer) clearInterval(intervalTimer);
  startupTimer = null;
  intervalTimer = null;
  schedulerStarted = false;
}
