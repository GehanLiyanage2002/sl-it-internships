import { z } from "zod";
import {
  INTERNSHIP_CATEGORIES,
  SOURCE_PLATFORMS,
  WORK_MODES,
} from "@/types/internship";

/**
 * Strips HTML tags, script blocks, and ASCII control characters to prevent XSS
 * and formatting corruption in stored plain text.
 */
export function stripHtml(input: string, maxLength = 2000): string {
  const withoutScripts = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ");
  const withoutTags = withoutScripts.replace(/<[^>]+>/g, " ");
  const decoded = withoutTags
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  const cleaned = decoded
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Validates that an external link is strictly http:// or https://,
 * has a valid public hostname, and contains no embedded credentials.
 */
export function validateExternalUrl(raw: string): { valid: true; url: string } | { valid: false; reason: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { valid: false, reason: "URL must be between 1 and 2048 characters." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: "Only http:// and https:// URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "Credentials in URLs are not allowed." };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes(".") || isPrivateOrLocalHost(host)) {
    return { valid: false, reason: "URL must point to a public internet domain." };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Detects loopback, private network, link-local, metadata, and local hostnames
 * to protect server-side fetchers against SSRF attacks.
 */
export function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain")
  ) {
    return true;
  }

  // IPv4 checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  // IPv6 private / link-local ranges
  if (
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("::ffff:127.") ||
    host.startsWith("::ffff:10.") ||
    host.startsWith("::ffff:192.168.") ||
    host.startsWith("::ffff:169.254.")
  ) {
    return true;
  }

  return false;
}

/**
 * Throws if a URL is unsafe for server-side HTTP fetching (SSRF guard).
 */
export function assertSafeFetchUrl(raw: string): URL {
  const result = validateExternalUrl(raw);
  if (!result.valid) {
    throw new Error(`Blocked unsafe URL: ${result.reason}`);
  }
  const parsed = new URL(result.url);
  if (parsed.protocol !== "https:") {
    throw new Error("Server-side aggregator only fetches HTTPS endpoints.");
  }
  return parsed;
}

export function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

const safeExternalUrlSchema = z
  .string()
  .trim()
  .refine((val) => validateExternalUrl(val).valid, {
    message: "Must be a valid public https:// or http:// URL.",
  })
  .transform((val) => {
    const res = validateExternalUrl(val);
    return res.valid ? res.url : val;
  });

export const internshipQuerySchema = z.object({
  q: z.string().max(120).optional().default(""),
  category: z.string().max(60).optional().default(""),
  workMode: z.string().max(30).optional().default(""),
  source: z.string().max(60).optional().default(""),
  location: z.string().max(80).optional().default(""),
  sort: z.enum(["newest", "deadline", "popular"]).optional().default("newest"),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(12),
});

export const submissionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, "Job title must be at least 4 characters.")
    .max(120, "Job title is too long.")
    .transform((s) => stripHtml(s, 120)),
  company: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters.")
    .max(100, "Company name is too long.")
    .transform((s) => stripHtml(s, 100)),
  category: z.enum(INTERNSHIP_CATEGORIES),
  workMode: z.enum(WORK_MODES),
  location: z
    .string()
    .trim()
    .min(2, "Location is required.")
    .max(80, "Location is too long.")
    .transform((s) => stripHtml(s, 80)),
  sourcePlatform: z.enum(SOURCE_PLATFORMS).default("Community"),
  applyUrl: safeExternalUrlSchema,
  sourceUrl: safeExternalUrlSchema.optional(),
  summary: z
    .string()
    .trim()
    .min(20, "Please provide a brief summary (at least 20 characters).")
    .max(1200, "Summary must be under 1200 characters.")
    .transform((s) => stripHtml(s, 1200)),
  skills: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(40)
        .transform((s) => stripHtml(s, 40))
    )
    .max(12)
    .optional()
    .default([]),
  requirements: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .max(160)
        .transform((s) => stripHtml(s, 160))
    )
    .max(8)
    .optional()
    .default([]),
  stipend: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable()
    .transform((s) => (s ? stripHtml(s, 60) : null)),
  duration: z
    .string()
    .trim()
    .max(50)
    .optional()
    .nullable()
    .transform((s) => (s ? stripHtml(s, 50) : null)),
  deadline: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val), {
      message: "Deadline must be in YYYY-MM-DD format.",
    })
    .transform((s) => (s ? s : null)),
  submittedBy: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable()
    .transform((s) => (s ? stripHtml(s, 100) : null)),
  // Anti-spam honeypot field — must stay empty for real users
  website_hp: z.string().max(100).optional().default(""),
});

export const adminLoginSchema = z.object({
  password: z.string().min(1, "Password is required.").max(200),
});

export const adminPatchSchema = z.object({
  status: z.enum(["active", "pending", "rejected", "archived"]).optional(),
  featured: z.boolean().optional(),
  verified: z.boolean().optional(),
});

export const aiExtractSchema = z.object({
  text: z
    .string()
    .trim()
    .min(30, "Paste at least 30 characters of the job description.")
    .max(8000, "Job text is too long (max 8000 characters)."),
  applyUrl: z.string().trim().max(2048).optional().default(""),
});
