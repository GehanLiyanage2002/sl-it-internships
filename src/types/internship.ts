export const INTERNSHIP_CATEGORIES = [
  "Software Engineering",
  "Full Stack",
  "Frontend",
  "Backend",
  "Mobile Development",
  "QA & Automation",
  "Data & AI",
  "DevOps & Cloud",
  "UI/UX Design",
  "Cybersecurity",
  "IT Support & Systems",
] as const;

export type InternshipCategory = (typeof INTERNSHIP_CATEGORIES)[number];

export const WORK_MODES = ["Remote", "Hybrid", "Onsite"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const SOURCE_PLATFORMS = [
  "Company Careers",
  "Rooster",
  "TopJobs",
  "LinkedIn",
  "Google Jobs",
  "Greenhouse",
  "Lever",
  "SmartRecruiters",
  "Community",
] as const;

export type SourcePlatform = (typeof SOURCE_PLATFORMS)[number];

export const INTERNSHIP_STATUSES = ["active", "pending", "rejected", "archived"] as const;
export type InternshipStatus = (typeof INTERNSHIP_STATUSES)[number];

export interface Internship {
  id: string;
  fingerprint: string;
  title: string;
  company: string;
  companyDomain: string | null;
  category: InternshipCategory;
  workMode: WorkMode;
  location: string;
  sourcePlatform: SourcePlatform;
  sourceUrl: string;
  applyUrl: string;
  summary: string;
  requirements: string[];
  skills: string[];
  stipend: string | null;
  duration: string | null;
  postedAt: string;
  deadline: string | null;
  clicks: number;
  verified: boolean;
  trustedDomain: boolean;
  lastVerifiedAt: string | null;
  httpStatus: number | null;
  featured: boolean;
  status: InternshipStatus;
  submittedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InternshipListResponse {
  items: Internship[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    categories: Record<string, number>;
    workModes: Record<string, number>;
    sources: Record<string, number>;
    locations: Record<string, number>;
  };
  stats: {
    activeCount: number;
    companyCount: number;
    sourceCount: number;
    newThisWeek: number;
    totalClicks: number;
  };
}

export interface RawJobPost {
  title: string;
  company: string;
  location?: string;
  description?: string;
  applyUrl: string;
  sourceUrl?: string;
  sourcePlatform: SourcePlatform;
  postedAt?: string;
  deadline?: string | null;
  stipend?: string | null;
  duration?: string | null;
}

export interface SourceSyncResult {
  sourceName: string;
  platform: SourcePlatform;
  fetched: number;
  matched: number;
  inserted: number;
  updated: number;
  skipped: number;
  error?: string;
}

export type SyncTriggerSource = "scheduled-24h" | "cron-api" | "admin-manual";

export interface SyncLogEntry {
  id: number;
  triggerSource: SyncTriggerSource;
  startedAt: string;
  finishedAt: string;
  usedGemini: boolean;
  totalFetched: number;
  totalInserted: number;
  totalUpdated: number;
  totalSkipped: number;
  details: SourceSyncResult[];
}

export interface AutoSyncStatus {
  enabled: boolean;
  intervalHours: number;
  running: boolean;
  lastSyncAt: string | null;
  nextSyncAt: string;
  lastTriggerSource: SyncTriggerSource | null;
  lastInserted: number;
}
