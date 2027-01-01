import { assertSafeFetchUrl, extractDomain } from "@/lib/security";

/**
 * Curated allowlist of trusted Sri Lankan IT employers, official ATS hosts,
 * and established Sri Lankan / global job portals.
 */
export const TRUSTED_JOB_DOMAINS = [
  // Verified Sri Lankan IT & Tech Employers
  "syscolabs.lk",
  "99x.io",
  "surge.global",
  "pickme.lk",
  "rootcode.ai",
  "creativesoftware.com",
  "dialog.lk",
  "calcey.com",
  "virtusa.com",
  "lseg.com",
  "mitesp.com",
  "zone24x7.com",
  "codegen.co.uk",
  "gapstars.net",
  "tiqri.com",
  "hsenidbiz.com",
  "wso2.com",
  "choreolabs.com",
  "ifs.com",
  // Verified Sri Lankan & Global Job Boards / ATS Platforms
  "topjobs.lk",
  "rooster.jobs",
  "xpress.jobs",
  "linkedin.com",
  "smartrecruiters.com",
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "workable.com",
  "bamboohr.com",
  "ashbyhq.com",
  "careers-page.com",
  "remotive.com",
] as const;

export const EXPIRED_JOB_PATTERNS: RegExp[] = [
  /job\s+(is\s+)?no\s+longer\s+available/i,
  /position\s+has\s+been\s+(filled|closed)/i,
  /this\s+(job|role|vacancy|opening)\s+(has\s+expired|is\s+closed|is\s+no\s+longer)/i,
  /no\s+longer\s+accepting\s+applications/i,
  /vacancy\s+has\s+(closed|expired)/i,
  /<title[^>]*>[^<]*\b404\b[^<]*<\/title>/i,
  /<title[^>]*>[^<]*page\s+not\s+found[^<]*<\/title>/i,
];

export interface LinkVerificationResult {
  url: string;
  finalUrl: string;
  available: boolean;
  trustedDomain: boolean;
  httpStatus: number;
  expiredSignal: boolean;
  verifiedAt: string;
  reason: string;
}

export function isTrustedJobDomain(url: string): boolean {
  const domain = extractDomain(url);
  if (!domain) return false;
  if (domain.endsWith(".lk")) return true;
  return TRUSTED_JOB_DOMAINS.some(
    (trusted) => domain === trusted || domain.endsWith(`.${trusted}`)
  );
}

export function detectExpiredJobPage(htmlOrText: string): boolean {
  return EXPIRED_JOB_PATTERNS.some((re) => re.test(htmlOrText));
}

export function isDeadlineExpired(deadline: string | null | undefined, now = Date.now()): boolean {
  if (!deadline) return false;
  // Treat deadline YYYY-MM-DD as valid until end of that day UTC
  const endOfDay = Date.parse(`${deadline}T23:59:59.999Z`);
  if (!Number.isFinite(endOfDay)) return false;
  return now > endOfDay;
}

/**
 * Performs an SSRF-safe live HTTP verification of an external job/apply URL
 * to confirm the posting is actually available and not a dead 404 or expired job page.
 */
export async function verifyJobLinkLive(
  url: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<LinkVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const trustedDomain = isTrustedJobDomain(url);
  const timeoutMs = options.timeoutMs ?? 10_000;
  const fetcher = options.fetchImpl ?? fetch;

  let safeUrl: URL;
  try {
    safeUrl = assertSafeFetchUrl(url);
  } catch (err) {
    return {
      url,
      finalUrl: url,
      available: false,
      trustedDomain: false,
      httpStatus: 0,
      expiredSignal: false,
      verifiedAt,
      reason: err instanceof Error ? err.message : "Blocked unsafe URL.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(safeUrl.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: controller.signal,
    });

    const finalUrl = res.url || safeUrl.toString();
    const finalTrusted = trustedDomain || isTrustedJobDomain(finalUrl);

    if (res.status === 404 || res.status === 410) {
      return {
        url,
        finalUrl,
        available: false,
        trustedDomain: finalTrusted,
        httpStatus: res.status,
        expiredSignal: true,
        verifiedAt,
        reason: `Link returned HTTP ${res.status} (job page not found or removed).`,
      };
    }

    if (res.status >= 500) {
      return {
        url,
        finalUrl,
        available: false,
        trustedDomain: finalTrusted,
        httpStatus: res.status,
        expiredSignal: false,
        verifiedAt,
        reason: `Remote server error (HTTP ${res.status}).`,
      };
    }

    // Some enterprise career sites use WAF bot challenges (403/429) for automated fetchers
    if ((res.status === 403 || res.status === 429) && finalTrusted) {
      return {
        url,
        finalUrl,
        available: true,
        trustedDomain: true,
        httpStatus: res.status,
        expiredSignal: false,
        verifiedAt,
        reason: `Trusted employer domain responded with bot protection (HTTP ${res.status}).`,
      };
    }

    if (res.status < 200 || res.status >= 400) {
      return {
        url,
        finalUrl,
        available: false,
        trustedDomain: finalTrusted,
        httpStatus: res.status,
        expiredSignal: false,
        verifiedAt,
        reason: `Unexpected HTTP status ${res.status}.`,
      };
    }

    const snippet = (await res.text()).slice(0, 24_000);
    if (detectExpiredJobPage(snippet)) {
      return {
        url,
        finalUrl,
        available: false,
        trustedDomain: finalTrusted,
        httpStatus: res.status,
        expiredSignal: true,
        verifiedAt,
        reason: "Page content indicates the job posting has expired or closed.",
      };
    }

    return {
      url,
      finalUrl,
      available: true,
      trustedDomain: finalTrusted,
      httpStatus: res.status,
      expiredSignal: false,
      verifiedAt,
      reason: `Verified live (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      url,
      finalUrl: url,
      available: false,
      trustedDomain,
      httpStatus: 0,
      expiredSignal: false,
      verifiedAt,
      reason: err instanceof Error ? err.message : "Failed to reach link.",
    };
  } finally {
    clearTimeout(timer);
  }
}
