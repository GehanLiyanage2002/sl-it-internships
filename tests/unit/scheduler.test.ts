import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDbForTests, listInternships, listSyncLogs } from "@/lib/db";
import { verifyCronSecret } from "@/lib/auth";
import { isSyncDue, getAutoSyncStatus } from "@/lib/aggregator/scheduler";
import { runAggregationSync } from "@/lib/aggregator/sync";
import type { JobSourceConnector } from "@/lib/aggregator/sources";

describe("24-Hour Auto-Sync Scheduler & Cron Security", () => {
  beforeEach(() => {
    process.env.DATABASE_PATH = ":memory:";
    process.env.CRON_SECRET = "test-cron-secret-xyz";
    delete process.env.GEMINI_API_KEY;
    closeDbForTests();
  });

  afterEach(() => {
    closeDbForTests();
  });

  it("correctly evaluates whether a 24-hour sync is due", () => {
    const now = Date.parse("2027-01-05T12:00:00.000Z");
    const twentyFourHours = 24 * 60 * 60 * 1000;

    // Never synced before -> due immediately
    expect(isSyncDue(null, now, twentyFourHours)).toBe(true);
    expect(isSyncDue(undefined, now, twentyFourHours)).toBe(true);

    // Synced 6 hours ago -> NOT due
    expect(isSyncDue("2027-01-05T06:00:00.000Z", now, twentyFourHours)).toBe(false);

    // Synced exactly 24 hours ago -> due
    expect(isSyncDue("2027-01-04T12:00:00.000Z", now, twentyFourHours)).toBe(true);

    // Synced 30 hours ago -> due
    expect(isSyncDue("2027-01-04T06:00:00.000Z", now, twentyFourHours)).toBe(true);
  });

  it("validates CRON_SECRET using timing-safe comparison", () => {
    expect(verifyCronSecret("test-cron-secret-xyz")).toBe(true);
    expect(verifyCronSecret("wrong-secret")).toBe(false);
    expect(verifyCronSecret("")).toBe(false);
    expect(verifyCronSecret(null)).toBe(false);
  });

  it("adds newly published Sri Lanka IT internships on sync and deduplicates on the next 24h run", async () => {
    const mockSources: JobSourceConnector[] = [
      {
        name: "Mock SL Career Board",
        platform: "Company Careers",
        async fetchJobs() {
          return [
            {
              title: "AI & Backend Software Engineering Intern",
              company: "Ceylon Cloud Labs",
              location: "Colombo, Sri Lanka (Hybrid)",
              description:
                "6 months paid internship in Colombo building Python, FastAPI, and Docker microservices.",
              applyUrl: "https://ceyloncloud.lk/careers/ai-intern",
              sourcePlatform: "Company Careers",
            },
            {
              title: "Senior Accountant",
              company: "Ceylon Cloud Labs",
              location: "Colombo, Sri Lanka",
              description: "Manage corporate tax audits.",
              applyUrl: "https://ceyloncloud.lk/careers/accountant",
              sourcePlatform: "Company Careers",
            },
          ];
        },
      },
    ];

    // First 24h scheduled sync inserts the new IT internship and skips non-IT role
    const firstRun = await runAggregationSync("scheduled-24h", mockSources);
    expect(firstRun.triggerSource).toBe("scheduled-24h");
    expect(firstRun.totalFetched).toBe(2);
    expect(firstRun.totalInserted).toBe(1);
    expect(firstRun.totalUpdated).toBe(0);
    expect(firstRun.totalSkipped).toBe(1);

    const found = listInternships({ q: "Ceylon Cloud Labs" });
    expect(found.total).toBe(1);

    // Second 24h sync updates the existing post instead of creating a duplicate
    const secondRun = await runAggregationSync("cron-api", mockSources);
    expect(secondRun.triggerSource).toBe("cron-api");
    expect(secondRun.totalInserted).toBe(0);
    expect(secondRun.totalUpdated).toBe(1);

    const foundAfter = listInternships({ q: "Ceylon Cloud Labs" });
    expect(foundAfter.total).toBe(1);

    // Sync logs and autoSync status reflect the latest run
    const logs = listSyncLogs(5);
    expect(logs).toHaveLength(2);
    const status = getAutoSyncStatus();
    expect(status.intervalHours).toBe(24);
    expect(status.lastSyncAt).toBe(secondRun.finishedAt);
    expect(status.lastTriggerSource).toBe("cron-api");
  });
});
