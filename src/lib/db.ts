import fs from "fs";
import path from "path";
import crypto from "crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  Internship,
  InternshipCategory,
  InternshipListResponse,
  InternshipStatus,
  SourcePlatform,
  SourceSyncResult,
  SyncLogEntry,
  SyncTriggerSource,
  WorkMode,
} from "@/types/internship";
import { extractDomain } from "@/lib/security";
import { INITIAL_SEED_INTERNSHIPS } from "@/lib/seed-data";
import { isTrustedJobDomain } from "@/lib/aggregator/verifier";

interface InternshipRow {
  id: string;
  fingerprint: string;
  title: string;
  company: string;
  company_domain: string | null;
  category: string;
  work_mode: string;
  location: string;
  source_platform: string;
  source_url: string;
  apply_url: string;
  summary: string;
  requirements_json: string;
  skills_json: string;
  stipend: string | null;
  duration: string | null;
  posted_at: string;
  deadline: string | null;
  clicks: number;
  verified: number;
  trusted_domain?: number;
  last_verified_at?: string | null;
  http_status?: number | null;
  featured: number;
  status: string;
  submitted_by: string | null;
  created_at: string;
  updated_at: string;
}

interface SyncLogRow {
  id: number;
  trigger_source?: string;
  started_at: string;
  finished_at: string;
  used_gemini: number;
  total_fetched: number;
  total_inserted: number;
  total_updated: number;
  total_skipped: number;
  details_json: string;
}

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

function resolveDatabasePath(): string {
  if (process.env.DATABASE_PATH === ":memory:") {
    return ":memory:";
  }
  const configured = process.env.DATABASE_PATH || "./data/internlk.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  const targetPath = resolveDatabasePath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
    dbInstance = null;
  }

  if (targetPath !== ":memory:") {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  if (targetPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");

  initSchema(db);
  seedIfEmpty(db);

  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function closeDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
    dbInstance = null;
    currentDbPath = null;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS internships (
      id TEXT PRIMARY KEY,
      fingerprint TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      company_domain TEXT,
      category TEXT NOT NULL,
      work_mode TEXT NOT NULL,
      location TEXT NOT NULL,
      source_platform TEXT NOT NULL,
      source_url TEXT NOT NULL,
      apply_url TEXT NOT NULL,
      summary TEXT NOT NULL,
      requirements_json TEXT NOT NULL DEFAULT '[]',
      skills_json TEXT NOT NULL DEFAULT '[]',
      stipend TEXT,
      duration TEXT,
      posted_at TEXT NOT NULL,
      deadline TEXT,
      clicks INTEGER NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 1,
      trusted_domain INTEGER NOT NULL DEFAULT 1,
      last_verified_at TEXT,
      http_status INTEGER,
      featured INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      submitted_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_internships_status_posted
      ON internships (status, posted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_internships_category
      ON internships (category);
    CREATE INDEX IF NOT EXISTS idx_internships_work_mode
      ON internships (work_mode);
    CREATE INDEX IF NOT EXISTS idx_internships_source
      ON internships (source_platform);

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_source TEXT NOT NULL DEFAULT 'admin-manual',
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      used_gemini INTEGER NOT NULL DEFAULT 0,
      total_fetched INTEGER NOT NULL DEFAULT 0,
      total_inserted INTEGER NOT NULL DEFAULT 0,
      total_updated INTEGER NOT NULL DEFAULT 0,
      total_skipped INTEGER NOT NULL DEFAULT 0,
      details_json TEXT NOT NULL DEFAULT '[]'
    );
  `);

  // Safe migrations for existing databases
  const intCols = db.prepare("PRAGMA table_info(internships)").all() as unknown as Array<{
    name: string;
  }>;
  if (!intCols.some((c) => c.name === "trusted_domain")) {
    db.exec("ALTER TABLE internships ADD COLUMN trusted_domain INTEGER NOT NULL DEFAULT 1;");
  }
  if (!intCols.some((c) => c.name === "last_verified_at")) {
    db.exec("ALTER TABLE internships ADD COLUMN last_verified_at TEXT;");
  }
  if (!intCols.some((c) => c.name === "http_status")) {
    db.exec("ALTER TABLE internships ADD COLUMN http_status INTEGER;");
  }

  const cols = db.prepare("PRAGMA table_info(sync_logs)").all() as unknown as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === "trigger_source")) {
    db.exec(
      "ALTER TABLE sync_logs ADD COLUMN trigger_source TEXT NOT NULL DEFAULT 'admin-manual';"
    );
  }
}

export function computeFingerprint(company: string, title: string, applyUrl: string): string {
  const normCompany = company.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const domain = extractDomain(applyUrl) ?? "";
  return crypto
    .createHash("sha256")
    .update(`${normCompany}|${normTitle}|${domain}`)
    .digest("hex")
    .slice(0, 24);
}

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function mapRow(row: InternshipRow): Internship {
  return {
    id: row.id,
    fingerprint: row.fingerprint,
    title: row.title,
    company: row.company,
    companyDomain: row.company_domain,
    category: row.category as InternshipCategory,
    workMode: row.work_mode as WorkMode,
    location: row.location,
    sourcePlatform: row.source_platform as SourcePlatform,
    sourceUrl: row.source_url,
    applyUrl: row.apply_url,
    summary: row.summary,
    requirements: safeJsonArray(row.requirements_json),
    skills: safeJsonArray(row.skills_json),
    stipend: row.stipend,
    duration: row.duration,
    postedAt: row.posted_at,
    deadline: row.deadline,
    clicks: row.clicks,
    verified: Boolean(row.verified),
    trustedDomain:
      row.trusted_domain !== undefined
        ? Boolean(row.trusted_domain)
        : isTrustedJobDomain(row.apply_url),
    lastVerifiedAt: row.last_verified_at ?? null,
    httpStatus: row.http_status ?? null,
    featured: Boolean(row.featured),
    status: row.status as InternshipStatus,
    submittedBy: row.submitted_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM internships").get() as { cnt: number };
  if (row && row.cnt > 0) return;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO internships (
      id, fingerprint, title, company, company_domain, category, work_mode, location,
      source_platform, source_url, apply_url, summary, requirements_json, skills_json,
      stipend, duration, posted_at, deadline, clicks, verified, trusted_domain,
      last_verified_at, http_status, featured, status, submitted_by, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?
    )
  `);

  const nowIso = new Date().toISOString();
  for (const item of INITIAL_SEED_INTERNSHIPS) {
    const fp = computeFingerprint(item.company, item.title, item.applyUrl);
    insert.run(
      item.id,
      fp,
      item.title,
      item.company,
      extractDomain(item.applyUrl),
      item.category,
      item.workMode,
      item.location,
      item.sourcePlatform,
      item.sourceUrl,
      item.applyUrl,
      item.summary,
      JSON.stringify(item.requirements),
      JSON.stringify(item.skills),
      item.stipend,
      item.duration,
      item.postedAt,
      item.deadline,
      item.clicks,
      item.verified ? 1 : 0,
      isTrustedJobDomain(item.applyUrl) ? 1 : 0,
      nowIso,
      200,
      item.featured ? 1 : 0,
      "active",
      null,
      nowIso,
      nowIso
    );
  }
}

export interface ListInternshipsParams {
  q?: string;
  category?: string;
  workMode?: string;
  source?: string;
  location?: string;
  sort?: "newest" | "deadline" | "popular";
  page?: number;
  pageSize?: number;
}

export function listInternships(params: ListInternshipsParams = {}): InternshipListResponse {
  const db = getDb();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 12));

  const conditions: string[] = ["status = 'active'"];
  const values: (string | number)[] = [];

  if (params.q && params.q.trim()) {
    const pattern = `%${params.q.trim().toLowerCase()}%`;
    conditions.push(
      "(LOWER(title) LIKE ? OR LOWER(company) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(skills_json) LIKE ? OR LOWER(location) LIKE ?)"
    );
    values.push(pattern, pattern, pattern, pattern, pattern);
  }
  if (params.category && params.category.trim()) {
    conditions.push("category = ?");
    values.push(params.category.trim());
  }
  if (params.workMode && params.workMode.trim()) {
    conditions.push("work_mode = ?");
    values.push(params.workMode.trim());
  }
  if (params.source && params.source.trim()) {
    conditions.push("source_platform = ?");
    values.push(params.source.trim());
  }
  if (params.location && params.location.trim()) {
    conditions.push("LOWER(location) LIKE ?");
    values.push(`%${params.location.trim().toLowerCase()}%`);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  let orderBy = "ORDER BY featured DESC, posted_at DESC";
  if (params.sort === "popular") {
    orderBy = "ORDER BY clicks DESC, posted_at DESC";
  } else if (params.sort === "deadline") {
    orderBy =
      "ORDER BY CASE WHEN deadline IS NULL THEN 1 ELSE 0 END ASC, deadline ASC, posted_at DESC";
  }

  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM internships ${whereClause}`)
    .get(...values) as { total: number };
  const total = countRow?.total ?? 0;

  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(`SELECT * FROM internships ${whereClause} ${orderBy} LIMIT ? OFFSET ?`)
    .all(...values, pageSize, offset) as unknown as InternshipRow[];

  // Compute facets & global stats over all active internships
  const activeRows = db
    .prepare(
      "SELECT category, work_mode, source_platform, location, company, posted_at, clicks FROM internships WHERE status = 'active'"
    )
    .all() as unknown as Array<{
    category: string;
    work_mode: string;
    source_platform: string;
    location: string;
    company: string;
    posted_at: string;
    clicks: number;
  }>;

  const categories: Record<string, number> = {};
  const workModes: Record<string, number> = {};
  const sources: Record<string, number> = {};
  const locations: Record<string, number> = {};
  const companies = new Set<string>();
  const uniqueSources = new Set<string>();
  let newThisWeek = 0;
  let totalClicks = 0;
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const r of activeRows) {
    categories[r.category] = (categories[r.category] ?? 0) + 1;
    workModes[r.work_mode] = (workModes[r.work_mode] ?? 0) + 1;
    sources[r.source_platform] = (sources[r.source_platform] ?? 0) + 1;
    locations[r.location] = (locations[r.location] ?? 0) + 1;
    companies.add(r.company.toLowerCase());
    uniqueSources.add(r.source_platform);
    totalClicks += r.clicks;
    if (Date.parse(r.posted_at) >= weekAgo) {
      newThisWeek += 1;
    }
  }

  return {
    items: rows.map(mapRow),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    facets: { categories, workModes, sources, locations },
    stats: {
      activeCount: activeRows.length,
      companyCount: companies.size,
      sourceCount: uniqueSources.size,
      newThisWeek,
      totalClicks,
    },
  };
}

export function getInternshipById(id: string): Internship | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM internships WHERE id = ?")
    .get(id) as unknown as InternshipRow | undefined;
  return row ? mapRow(row) : null;
}

export function incrementInternshipClicks(id: string): { applyUrl: string; clicks: number } | null {
  const db = getDb();
  const existing = db
    .prepare("SELECT apply_url, clicks FROM internships WHERE id = ? AND status = 'active'")
    .get(id) as unknown as { apply_url: string; clicks: number } | undefined;

  if (!existing) return null;

  db.prepare("UPDATE internships SET clicks = clicks + 1 WHERE id = ?").run(id);
  return { applyUrl: existing.apply_url, clicks: existing.clicks + 1 };
}

export interface CreateInternshipInput {
  title: string;
  company: string;
  category: InternshipCategory;
  workMode: WorkMode;
  location: string;
  sourcePlatform: SourcePlatform;
  sourceUrl?: string;
  applyUrl: string;
  summary: string;
  requirements?: string[];
  skills?: string[];
  stipend?: string | null;
  duration?: string | null;
  postedAt?: string;
  deadline?: string | null;
  verified?: boolean;
  trustedDomain?: boolean;
  lastVerifiedAt?: string | null;
  httpStatus?: number | null;
  featured?: boolean;
  status?: InternshipStatus;
  submittedBy?: string | null;
}

export function recordInternshipVerification(
  id: string,
  result: {
    available: boolean;
    trustedDomain: boolean;
    httpStatus: number;
    verifiedAt: string;
    archiveIfUnavailable?: boolean;
  }
): void {
  const db = getDb();
  if (!result.available && result.archiveIfUnavailable) {
    db.prepare(
      `UPDATE internships
       SET status = 'archived', verified = 0, trusted_domain = ?, last_verified_at = ?, http_status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      result.trustedDomain ? 1 : 0,
      result.verifiedAt,
      result.httpStatus,
      result.verifiedAt,
      id
    );
    return;
  }

  db.prepare(
    `UPDATE internships
     SET verified = ?, trusted_domain = ?, last_verified_at = ?, http_status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    result.available ? 1 : 0,
    result.trustedDomain ? 1 : 0,
    result.verifiedAt,
    result.httpStatus,
    result.verifiedAt,
    id
  );
}

export function createSubmission(input: CreateInternshipInput): {
  internship: Internship;
  duplicate: boolean;
} {
  const db = getDb();
  const fingerprint = computeFingerprint(input.company, input.title, input.applyUrl);

  const existing = db
    .prepare("SELECT * FROM internships WHERE fingerprint = ?")
    .get(fingerprint) as unknown as InternshipRow | undefined;

  if (existing) {
    return { internship: mapRow(existing), duplicate: true };
  }

  const id = `int_${crypto.randomBytes(6).toString("hex")}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO internships (
      id, fingerprint, title, company, company_domain, category, work_mode, location,
      source_platform, source_url, apply_url, summary, requirements_json, skills_json,
      stipend, duration, posted_at, deadline, clicks, verified, trusted_domain,
      last_verified_at, http_status, featured, status, submitted_by, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, 0, ?, ?,
      ?, ?, ?, ?, ?, ?, ?
    )
  `).run(
    id,
    fingerprint,
    input.title,
    input.company,
    extractDomain(input.applyUrl),
    input.category,
    input.workMode,
    input.location,
    input.sourcePlatform,
    input.sourceUrl || input.applyUrl,
    input.applyUrl,
    input.summary,
    JSON.stringify(input.requirements ?? []),
    JSON.stringify(input.skills ?? []),
    input.stipend ?? null,
    input.duration ?? null,
    input.postedAt ?? nowIso,
    input.deadline ?? null,
    input.verified ? 1 : 0,
    (input.trustedDomain ?? isTrustedJobDomain(input.applyUrl)) ? 1 : 0,
    input.lastVerifiedAt ?? null,
    input.httpStatus ?? null,
    input.featured ? 1 : 0,
    input.status ?? "pending",
    input.submittedBy ?? null,
    nowIso,
    nowIso
  );

  const created = getInternshipById(id)!;
  return { internship: created, duplicate: false };
}

export function upsertAggregatedInternship(
  input: CreateInternshipInput
): "inserted" | "updated" {
  const db = getDb();
  const fingerprint = computeFingerprint(input.company, input.title, input.applyUrl);
  const nowIso = new Date().toISOString();

  const existing = db
    .prepare("SELECT id FROM internships WHERE fingerprint = ?")
    .get(fingerprint) as unknown as { id: string } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE internships
      SET summary = ?, skills_json = ?, requirements_json = ?,
          work_mode = ?, location = ?, deadline = COALESCE(?, deadline),
          stipend = COALESCE(?, stipend), verified = 1,
          trusted_domain = ?, last_verified_at = COALESCE(?, last_verified_at),
          http_status = COALESCE(?, http_status), updated_at = ?
      WHERE id = ?
    `).run(
      input.summary,
      JSON.stringify(input.skills ?? []),
      JSON.stringify(input.requirements ?? []),
      input.workMode,
      input.location,
      input.deadline ?? null,
      input.stipend ?? null,
      (input.trustedDomain ?? isTrustedJobDomain(input.applyUrl)) ? 1 : 0,
      input.lastVerifiedAt ?? nowIso,
      input.httpStatus ?? 200,
      nowIso,
      existing.id
    );
    return "updated";
  }

  const id = `int_${crypto.randomBytes(6).toString("hex")}`;
  db.prepare(`
    INSERT INTO internships (
      id, fingerprint, title, company, company_domain, category, work_mode, location,
      source_platform, source_url, apply_url, summary, requirements_json, skills_json,
      stipend, duration, posted_at, deadline, clicks, verified, trusted_domain,
      last_verified_at, http_status, featured, status, submitted_by, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, 0, 1, ?,
      ?, ?, 0, 'active', NULL, ?, ?
    )
  `).run(
    id,
    fingerprint,
    input.title,
    input.company,
    extractDomain(input.applyUrl),
    input.category,
    input.workMode,
    input.location,
    input.sourcePlatform,
    input.sourceUrl || input.applyUrl,
    input.applyUrl,
    input.summary,
    JSON.stringify(input.requirements ?? []),
    JSON.stringify(input.skills ?? []),
    input.stipend ?? null,
    input.duration ?? null,
    input.postedAt ?? nowIso,
    input.deadline ?? null,
    (input.trustedDomain ?? isTrustedJobDomain(input.applyUrl)) ? 1 : 0,
    input.lastVerifiedAt ?? nowIso,
    input.httpStatus ?? 200,
    nowIso,
    nowIso
  );
  return "inserted";
}

export function listAdminInternships(statusFilter?: InternshipStatus): Internship[] {
  const db = getDb();
  const rows = statusFilter
    ? (db
        .prepare("SELECT * FROM internships WHERE status = ? ORDER BY created_at DESC")
        .all(statusFilter) as unknown as InternshipRow[])
    : (db
        .prepare("SELECT * FROM internships ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, created_at DESC")
        .all() as unknown as InternshipRow[]);

  return rows.map(mapRow);
}

export function updateInternshipAdmin(
  id: string,
  updates: { status?: InternshipStatus; featured?: boolean; verified?: boolean }
): Internship | null {
  const db = getDb();
  const existing = getInternshipById(id);
  if (!existing) return null;

  const nextStatus = updates.status ?? existing.status;
  const nextFeatured = updates.featured !== undefined ? (updates.featured ? 1 : 0) : existing.featured ? 1 : 0;
  const nextVerified =
    updates.verified !== undefined
      ? updates.verified
        ? 1
        : 0
      : nextStatus === "active"
        ? 1
        : existing.verified
          ? 1
          : 0;

  db.prepare(
    "UPDATE internships SET status = ?, featured = ?, verified = ?, updated_at = ? WHERE id = ?"
  ).run(nextStatus, nextFeatured, nextVerified, new Date().toISOString(), id);

  return getInternshipById(id);
}

export function deleteInternship(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM internships WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export function recordSyncLog(entry: Omit<SyncLogEntry, "id">): SyncLogEntry {
  const db = getDb();
  const result = db
    .prepare(`
      INSERT INTO sync_logs (
        trigger_source, started_at, finished_at, used_gemini, total_fetched,
        total_inserted, total_updated, total_skipped, details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.triggerSource,
      entry.startedAt,
      entry.finishedAt,
      entry.usedGemini ? 1 : 0,
      entry.totalFetched,
      entry.totalInserted,
      entry.totalUpdated,
      entry.totalSkipped,
      JSON.stringify(entry.details)
    );

  return {
    ...entry,
    id: Number(result.lastInsertRowid),
  };
}

function mapSyncLogRow(row: SyncLogRow): SyncLogEntry {
  let details: SourceSyncResult[] = [];
  try {
    details = JSON.parse(row.details_json) as SourceSyncResult[];
  } catch {
    details = [];
  }
  const trigger: SyncTriggerSource =
    row.trigger_source === "scheduled-24h" ||
    row.trigger_source === "cron-api" ||
    row.trigger_source === "admin-manual"
      ? row.trigger_source
      : "admin-manual";

  return {
    id: row.id,
    triggerSource: trigger,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    usedGemini: Boolean(row.used_gemini),
    totalFetched: row.total_fetched,
    totalInserted: row.total_inserted,
    totalUpdated: row.total_updated,
    totalSkipped: row.total_skipped,
    details,
  };
}

export function listSyncLogs(limit = 10): SyncLogEntry[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM sync_logs ORDER BY id DESC LIMIT ?")
    .all(limit) as unknown as SyncLogRow[];

  return rows.map(mapSyncLogRow);
}

export function getLatestSyncLog(): SyncLogEntry | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM sync_logs ORDER BY id DESC LIMIT 1")
    .get() as unknown as SyncLogRow | undefined;

  return row ? mapSyncLogRow(row) : null;
}
