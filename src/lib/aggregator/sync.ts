import type {
  SourceSyncResult,
  SyncLogEntry,
  SyncTriggerSource,
} from "@/types/internship";
import {
  listAdminInternships,
  recordInternshipVerification,
  recordSyncLog,
  upsertAggregatedInternship,
} from "@/lib/db";
import { classifyJobPosting, isGeminiConfigured } from "@/lib/aggregator/gemini";
import {
  getConfiguredSources,
  type JobSourceConnector,
} from "@/lib/aggregator/sources";
import {
  isDeadlineExpired,
  verifyJobLinkLive,
  type LinkVerificationResult,
} from "@/lib/aggregator/verifier";

let activeSyncPromise: Promise<SyncLogEntry> | null = null;

export function isSyncInProgress(): boolean {
  return activeSyncPromise !== null;
}

export interface SyncOptions {
  customSources?: JobSourceConnector[];
  skipLiveLinkCheck?: boolean;
  skipActiveAudit?: boolean;
}

export interface ActiveLinkAuditReport {
  checked: number;
  verifiedLive: number;
  archivedBroken: number;
  archivedExpired: number;
  results: Array<{
    id: string;
    title: string;
    company: string;
    applyUrl: string;
    available: boolean;
    trustedDomain: boolean;
    httpStatus: number;
    archived: boolean;
    reason: string;
  }>;
}

/**
 * Re-verifies every currently active internship's external URL and deadline.
 * Automatically archives any listing whose link returns 404/410, shows an expired
 * job notice, or has passed its closing date.
 */
export async function verifyAllActiveInternships(
  fetchImpl?: typeof fetch
): Promise<ActiveLinkAuditReport> {
  const activeItems = listAdminInternships("active");
  const results: ActiveLinkAuditReport["results"] = [];
  let verifiedLive = 0;
  let archivedBroken = 0;
  let archivedExpired = 0;

  for (const item of activeItems) {
    if (isDeadlineExpired(item.deadline)) {
      const nowIso = new Date().toISOString();
      recordInternshipVerification(item.id, {
        available: false,
        trustedDomain: item.trustedDomain,
        httpStatus: item.httpStatus ?? 200,
        verifiedAt: nowIso,
        archiveIfUnavailable: true,
      });
      archivedExpired += 1;
      results.push({
        id: item.id,
        title: item.title,
        company: item.company,
        applyUrl: item.applyUrl,
        available: false,
        trustedDomain: item.trustedDomain,
        httpStatus: item.httpStatus ?? 200,
        archived: true,
        reason: `Closing date (${item.deadline}) has passed.`,
      });
      continue;
    }

    const check: LinkVerificationResult = await verifyJobLinkLive(item.applyUrl, {
      timeoutMs: 10_000,
      fetchImpl,
    });

    // Only auto-archive on definitive broken/expired signals (404, 410, expired text)
    // so transient local network outages don't wipe out valid listings.
    const shouldArchive = !check.available && (check.expiredSignal || check.httpStatus === 404 || check.httpStatus === 410);

    recordInternshipVerification(item.id, {
      available: check.available,
      trustedDomain: check.trustedDomain,
      httpStatus: check.httpStatus,
      verifiedAt: check.verifiedAt,
      archiveIfUnavailable: shouldArchive,
    });

    if (check.available) {
      verifiedLive += 1;
    } else if (shouldArchive) {
      archivedBroken += 1;
    }

    results.push({
      id: item.id,
      title: item.title,
      company: item.company,
      applyUrl: item.applyUrl,
      available: check.available,
      trustedDomain: check.trustedDomain,
      httpStatus: check.httpStatus,
      archived: shouldArchive,
      reason: check.reason,
    });
  }

  return {
    checked: activeItems.length,
    verifiedLive,
    archivedBroken,
    archivedExpired,
    results,
  };
}

export async function runAggregationSync(
  triggerSource: SyncTriggerSource = "admin-manual",
  customSourcesOrOptions?: JobSourceConnector[] | SyncOptions
): Promise<SyncLogEntry> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const options: SyncOptions = Array.isArray(customSourcesOrOptions)
    ? { customSources: customSourcesOrOptions, skipLiveLinkCheck: true, skipActiveAudit: true }
    : customSourcesOrOptions ?? {};

  activeSyncPromise = executeSync(triggerSource, options).finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

async function executeSync(
  triggerSource: SyncTriggerSource,
  options: SyncOptions
): Promise<SyncLogEntry> {
  const startedAt = new Date().toISOString();
  const sources = options.customSources ?? getConfiguredSources();
  const details: SourceSyncResult[] = [];
  let totalFetched = 0;
  let totalInserted = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let usedGeminiAny = false;

  for (const source of sources) {
    const result: SourceSyncResult = {
      sourceName: source.name,
      platform: source.platform,
      fetched: 0,
      matched: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
    };

    try {
      const rawPosts = await source.fetchJobs();
      result.fetched = rawPosts.length;
      totalFetched += rawPosts.length;

      for (const raw of rawPosts) {
        const { result: classified, usedGemini } = await classifyJobPosting(raw);
        if (usedGemini) usedGeminiAny = true;

        if (!classified.isSriLankaItInternship || isDeadlineExpired(classified.deadline)) {
          result.skipped += 1;
          totalSkipped += 1;
          continue;
        }

        let trustedDomain = true;
        let httpStatus: number | null = 200;
        let lastVerifiedAt: string | null = new Date().toISOString();

        if (!options.skipLiveLinkCheck) {
          const linkCheck = await verifyJobLinkLive(raw.applyUrl, { timeoutMs: 8_000 });
          if (!linkCheck.available) {
            result.skipped += 1;
            totalSkipped += 1;
            continue;
          }
          trustedDomain = linkCheck.trustedDomain;
          httpStatus = linkCheck.httpStatus;
          lastVerifiedAt = linkCheck.verifiedAt;
        }

        result.matched += 1;
        const action = upsertAggregatedInternship({
          title: classified.title,
          company: classified.company,
          category: classified.category,
          workMode: classified.workMode,
          location: classified.location,
          sourcePlatform: raw.sourcePlatform,
          sourceUrl: raw.sourceUrl || raw.applyUrl,
          applyUrl: raw.applyUrl,
          summary: classified.summary,
          requirements: classified.requirements,
          skills: classified.skills,
          stipend: classified.stipend,
          duration: classified.duration,
          postedAt: raw.postedAt || new Date().toISOString(),
          deadline: classified.deadline,
          verified: true,
          trustedDomain,
          lastVerifiedAt,
          httpStatus,
          status: "active",
        });

        if (action === "inserted") {
          result.inserted += 1;
          totalInserted += 1;
        } else {
          result.updated += 1;
          totalUpdated += 1;
        }
      }
    } catch (err) {
      result.error = err instanceof Error ? err.message : "Source fetch failed";
    }

    details.push(result);
  }

  // Re-verify existing active listings and prune dead/expired ones automatically
  if (!options.skipActiveAudit) {
    try {
      await verifyAllActiveInternships();
    } catch {
      // Keep sync log resilient if network is offline
    }
  }

  const finishedAt = new Date().toISOString();
  return recordSyncLog({
    triggerSource,
    startedAt,
    finishedAt,
    usedGemini: usedGeminiAny || isGeminiConfigured(),
    totalFetched,
    totalInserted,
    totalUpdated,
    totalSkipped,
    details,
  });
}
