import type {
  SourceSyncResult,
  SyncLogEntry,
  SyncTriggerSource,
} from "@/types/internship";
import { recordSyncLog, upsertAggregatedInternship } from "@/lib/db";
import { classifyJobPosting, isGeminiConfigured } from "@/lib/aggregator/gemini";
import {
  getConfiguredSources,
  type JobSourceConnector,
} from "@/lib/aggregator/sources";

let activeSyncPromise: Promise<SyncLogEntry> | null = null;

export function isSyncInProgress(): boolean {
  return activeSyncPromise !== null;
}

export async function runAggregationSync(
  triggerSource: SyncTriggerSource = "admin-manual",
  customSources?: JobSourceConnector[]
): Promise<SyncLogEntry> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = executeSync(triggerSource, customSources).finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

async function executeSync(
  triggerSource: SyncTriggerSource,
  customSources?: JobSourceConnector[]
): Promise<SyncLogEntry> {
  const startedAt = new Date().toISOString();
  const sources = customSources ?? getConfiguredSources();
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

        if (!classified.isSriLankaItInternship) {
          result.skipped += 1;
          totalSkipped += 1;
          continue;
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
