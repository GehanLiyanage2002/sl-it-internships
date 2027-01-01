import type { RawJobPost, SourcePlatform } from "@/types/internship";
import { assertSafeFetchUrl, stripHtml, validateExternalUrl } from "@/lib/security";

export interface JobSourceConnector {
  name: string;
  platform: SourcePlatform;
  fetchJobs: () => Promise<RawJobPost[]>;
}

async function safeFetchJson<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 10_000
): Promise<T> {
  const safeUrl = assertSafeFetchUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "InternLK-Bot/1.0 (+https://internlk.local)",
        ...headers,
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function safeFetchText(url: string, timeoutMs = 10_000): Promise<string> {
  const safeUrl = assertSafeFetchUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        "User-Agent": "InternLK-Bot/1.0 (+https://internlk.local)",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    // Cap feed payload size to 1MB to protect memory
    return text.slice(0, 1_000_000);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * TopJobs.lk public IT job boards connector (Sri Lanka's largest live job portal).
 * Pulls live Software/DB/QA/Web (FA=SDQ) and Hardware/Networks/Systems (FA=HNS) vacancies.
 */
function createTopJobsConnector(functionalArea: "SDQ" | "HNS", label: string): JobSourceConnector {
  return {
    name: `TopJobs.lk (${label})`,
    platform: "TopJobs",
    async fetchJobs() {
      const listUrl = `https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=${functionalArea}`;
      const html = await safeFetchText(listUrl, 12_000);
      const rows = html.match(/<tr[^>]*id=["']tr\d+["'][\s\S]*?<\/tr>/gi) ?? [];
      const posts: RawJobPost[] = [];

      for (const row of rows) {
        const clickMatch = row.match(
          /createAlert\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'/i
        );
        const titleMatch = row.match(/<h2[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/h2>/i);
        const companyMatch = row.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        if (!clickMatch || !titleMatch || !companyMatch) continue;

        const [, rid, ac, jc, ec] = clickMatch;
        const title = stripHtml(titleMatch[1], 120);
        const company = stripHtml(companyMatch[1], 100);
        if (!title || !company) continue;

        // Pre-filter for intern/trainee openings before classification
        if (!/\b(intern|internship|trainee|undergraduate|industrial training)\b/i.test(title)) {
          continue;
        }

        const tds = Array.from(row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
          stripHtml(m[1], 400)
        );
        const descSnippet = tds[3] && !/please refer/i.test(tds[3]) ? tds[3] : "";
        const openingRaw = tds[4] || "";
        const closingRaw = tds[5] || "";
        const cityRaw = tds[6] || "";

        const postedDate = Date.parse(openingRaw);
        const closingDate = Date.parse(closingRaw);

        const applyUrl = `https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=${encodeURIComponent(
          rid
        )}&ac=${encodeURIComponent(ac)}&jc=${encodeURIComponent(jc)}&ec=${encodeURIComponent(
          ec
        )}&pg=applicant/vacancybyfunctionalarea.jsp`;

        if (!validateExternalUrl(applyUrl).valid) continue;

        const location = cityRaw ? `${cityRaw}, Sri Lanka` : "Colombo, Sri Lanka";
        posts.push({
          title,
          company,
          location,
          description:
            descSnippet ||
            `Verified TopJobs.lk IT internship/trainee opening: ${title} at ${company} (${location}).`,
          applyUrl,
          sourceUrl: listUrl,
          sourcePlatform: "TopJobs",
          postedAt: Number.isFinite(postedDate)
            ? new Date(postedDate).toISOString()
            : new Date().toISOString(),
          deadline: Number.isFinite(closingDate)
            ? new Date(closingDate).toISOString().slice(0, 10)
            : null,
        });
      }

      return posts;
    },
  };
}

/**
 * SmartRecruiters public career board connector (used by major employers in SL like IFS).
 */
function createSmartRecruitersConnector(companySlug: string, companyName: string): JobSourceConnector {
  return {
    name: `${companyName} (SmartRecruiters)`,
    platform: "SmartRecruiters",
    async fetchJobs() {
      const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(
        companySlug
      )}/postings?q=intern&limit=50`;
      const data = await safeFetchJson<{
        content?: Array<{
          id?: string;
          name?: string;
          location?: { city?: string; country?: string; remote?: boolean };
          releasedDate?: string;
        }>;
      }>(url);

      const posts: RawJobPost[] = [];
      for (const job of data.content ?? []) {
        const applyUrl = job.id
          ? `https://jobs.smartrecruiters.com/${companySlug}/${job.id}`
          : "";
        if (!job.name || !validateExternalUrl(applyUrl).valid) continue;

        const city = job.location?.city || "";
        const country =
          job.location?.country?.toUpperCase() === "LK"
            ? "Sri Lanka"
            : job.location?.country || "";
        const location = [city, country].filter(Boolean).join(", ");

        posts.push({
          title: job.name,
          company: companyName,
          location: location || (job.location?.remote ? "Remote" : ""),
          description: `${job.name} at ${companyName} in ${location}.`,
          applyUrl,
          sourceUrl: `https://careers.smartrecruiters.com/${companySlug}`,
          sourcePlatform: "SmartRecruiters",
          postedAt: job.releasedDate,
        });
      }
      return posts;
    },
  };
}

/**
 * Greenhouse public job board connector.
 */
function createGreenhouseConnector(boardToken: string, companyName: string): JobSourceConnector {
  return {
    name: `${companyName} (Greenhouse)`,
    platform: "Greenhouse",
    async fetchJobs() {
      const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(
        boardToken
      )}/jobs?content=true`;
      const data = await safeFetchJson<{
        jobs?: Array<{
          title?: string;
          absolute_url?: string;
          location?: { name?: string };
          content?: string;
          updated_at?: string;
        }>;
      }>(url);

      const posts: RawJobPost[] = [];
      for (const job of data.jobs ?? []) {
        if (!job.title || !job.absolute_url || !validateExternalUrl(job.absolute_url).valid) {
          continue;
        }
        posts.push({
          title: job.title,
          company: companyName,
          location: job.location?.name || "",
          description: job.content || job.title,
          applyUrl: job.absolute_url,
          sourceUrl: `https://boards.greenhouse.io/${boardToken}`,
          sourcePlatform: "Greenhouse",
          postedAt: job.updated_at,
        });
      }
      return posts;
    },
  };
}

/**
 * Lever public postings JSON connector.
 */
export function createLeverConnector(companySlug: string, companyName: string): JobSourceConnector {
  return {
    name: `${companyName} (Lever)`,
    platform: "Lever",
    async fetchJobs() {
      const url = `https://api.lever.co/v0/postings/${encodeURIComponent(companySlug)}?mode=json`;
      const data = await safeFetchJson<
        Array<{
          text?: string;
          hostedUrl?: string;
          applyUrl?: string;
          categories?: { location?: string; team?: string };
          descriptionPlain?: string;
          createdAt?: number;
        }>
      >(url);

      const posts: RawJobPost[] = [];
      for (const job of Array.isArray(data) ? data : []) {
        const targetUrl = job.hostedUrl || job.applyUrl || "";
        if (!job.text || !validateExternalUrl(targetUrl).valid) continue;

        posts.push({
          title: job.text,
          company: companyName,
          location: job.categories?.location || "",
          description: job.descriptionPlain || `${job.text} - ${job.categories?.team || ""}`,
          applyUrl: targetUrl,
          sourceUrl: `https://jobs.lever.co/${companySlug}`,
          sourcePlatform: "Lever",
          postedAt: job.createdAt ? new Date(job.createdAt).toISOString() : undefined,
        });
      }
      return posts;
    },
  };
}

/**
 * Remotive public API for worldwide/Sri Lanka remote IT internships.
 */
function createRemotiveConnector(): JobSourceConnector {
  return {
    name: "Remotive Remote Tech Internships",
    platform: "Company Careers",
    async fetchJobs() {
      const url = "https://remotive.com/api/remote-jobs?search=intern&limit=40";
      const data = await safeFetchJson<{
        jobs?: Array<{
          title?: string;
          company_name?: string;
          candidate_required_location?: string;
          description?: string;
          url?: string;
          publication_date?: string;
          salary?: string;
        }>;
      }>(url);

      const posts: RawJobPost[] = [];
      for (const job of data.jobs ?? []) {
        if (!job.title || !job.company_name || !job.url) continue;
        if (!validateExternalUrl(job.url).valid) continue;

        const reqLoc = (job.candidate_required_location || "").toLowerCase();
        const openToSriLanka =
          reqLoc.includes("sri lanka") ||
          reqLoc.includes("worldwide") ||
          reqLoc.includes("anywhere") ||
          reqLoc.includes("asia");
        if (!openToSriLanka) continue;

        posts.push({
          title: job.title,
          company: job.company_name,
          location: "Remote (Sri Lanka / Worldwide)",
          description: job.description || job.title,
          applyUrl: job.url,
          sourceUrl: job.url,
          sourcePlatform: "Company Careers",
          postedAt: job.publication_date,
          stipend: job.salary || null,
        });
      }
      return posts;
    },
  };
}

/**
 * Custom RSS/Atom job feed connector configured via EXTRA_RSS_FEEDS env var
 * (comma-separated public HTTPS RSS URLs for company or university boards).
 */
function createRssFeedConnector(feedUrl: string): JobSourceConnector {
  return {
    name: `RSS Feed (${new URL(feedUrl).hostname})`,
    platform: "Company Careers",
    async fetchJobs() {
      const xml = await safeFetchText(feedUrl);
      const items = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
      const posts: RawJobPost[] = [];

      for (const item of items.slice(0, 40)) {
        const titleMatch = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const linkMatch = item.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
        const descMatch = item.match(
          /<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i
        );
        const dateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);

        const title = stripHtml(titleMatch?.[1] || "", 120);
        const applyUrl = (linkMatch?.[1] || "").trim();
        if (!title || !validateExternalUrl(applyUrl).valid) continue;

        posts.push({
          title,
          company: new URL(feedUrl).hostname.replace(/^www\./, ""),
          location: "Sri Lanka",
          description: stripHtml(descMatch?.[1] || title, 2000),
          applyUrl,
          sourceUrl: feedUrl,
          sourcePlatform: "Company Careers",
          postedAt: dateMatch?.[1] ? new Date(dateMatch[1]).toISOString() : undefined,
        });
      }
      return posts;
    },
  };
}

/**
 * RapidAPI JSearch connector — reliably pulls LinkedIn, Indeed, Glassdoor & Google Jobs
 * for Sri Lanka IT internships when JSEARCH_API_KEY is configured in .env.local.
 */
function createJSearchConnector(): JobSourceConnector {
  return {
    name: "LinkedIn & Google Jobs (JSearch API)",
    platform: "LinkedIn",
    async fetchJobs() {
      const apiKey = process.env.JSEARCH_API_KEY?.trim();
      if (!apiKey) {
        return [];
      }

      const query = encodeURIComponent("software OR IT intern in Sri Lanka");
      const url = `https://jsearch.p.rapidapi.com/search?query=${query}&page=1&num_pages=2&date_posted=week`;

      const data = await safeFetchJson<{
        data?: Array<{
          job_title?: string;
          employer_name?: string;
          job_city?: string;
          job_country?: string;
          job_is_remote?: boolean;
          job_description?: string;
          job_apply_link?: string;
          job_publisher?: string;
          job_posted_at_datetime_utc?: string;
        }>;
      }>(url, {
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": "jsearch.p.rapidapi.com",
      });

      const posts: RawJobPost[] = [];
      for (const item of data.data ?? []) {
        if (!item.job_title || !item.employer_name || !item.job_apply_link) continue;
        if (!validateExternalUrl(item.job_apply_link).valid) continue;

        const publisher = (item.job_publisher || "").toLowerCase();
        const platform: SourcePlatform = publisher.includes("linkedin")
          ? "LinkedIn"
          : "Google Jobs";

        const location = item.job_is_remote
          ? "Remote (Sri Lanka)"
          : [item.job_city, item.job_country === "LK" ? "Sri Lanka" : item.job_country]
              .filter(Boolean)
              .join(", ") || "Sri Lanka";

        posts.push({
          title: item.job_title,
          company: item.employer_name,
          location,
          description: item.job_description || item.job_title,
          applyUrl: item.job_apply_link,
          sourceUrl: item.job_apply_link,
          sourcePlatform: platform,
          postedAt: item.job_posted_at_datetime_utc,
        });
      }
      return posts;
    },
  };
}

export function getConfiguredSources(): JobSourceConnector[] {
  const sources: JobSourceConnector[] = [
    createTopJobsConnector("SDQ", "IT Software / QA / Web"),
    createTopJobsConnector("HNS", "IT Networks / Systems"),
    createSmartRecruitersConnector("IFS1", "IFS Sri Lanka"),
    createGreenhouseConnector("pickme", "PickMe"),
    createRemotiveConnector(),
  ];

  if (process.env.JSEARCH_API_KEY?.trim()) {
    sources.push(createJSearchConnector());
  }

  const extraRss = (process.env.EXTRA_RSS_FEEDS || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  for (const feedUrl of extraRss) {
    try {
      assertSafeFetchUrl(feedUrl);
      sources.push(createRssFeedConnector(feedUrl));
    } catch {
      // Ignore invalid or unsafe custom feed URLs
    }
  }

  return sources;
}
