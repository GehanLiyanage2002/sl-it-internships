import {
  INTERNSHIP_CATEGORIES,
  WORK_MODES,
  type RawJobPost,
  type WorkMode,
} from "@/types/internship";
import { stripHtml } from "@/lib/security";
import {
  classifyWithRules,
  normalizeCategory,
  type ClassifiedInternship,
} from "@/lib/aggregator/classifier";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

interface GeminiJsonResponse {
  isSriLankaItInternship?: boolean;
  reason?: string;
  title?: string;
  company?: string;
  category?: string;
  workMode?: string;
  location?: string;
  summary?: string;
  skills?: string[];
  requirements?: string[];
  stipend?: string | null;
  duration?: string | null;
  deadline?: string | null;
}

export function parseGeminiJsonPayload(rawText: string): GeminiJsonResponse | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as GeminiJsonResponse;
  } catch {
    return null;
  }
}

/**
 * Uses Google Gemini (gemini-2.5-flash by default) to classify and extract
 * structured fields from a raw job posting. Automatically falls back to the
 * deterministic rule-based classifier if GEMINI_API_KEY is unset or unavailable.
 */
export async function classifyJobPosting(
  post: RawJobPost
): Promise<{ result: ClassifiedInternship; usedGemini: boolean }> {
  const fallback = classifyWithRules(post);

  if (!isGeminiConfigured()) {
    return { result: fallback, usedGemini: false };
  }

  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    "You are an expert job classifier for a Sri Lanka IT Internship portal.",
    "Analyze the job posting below and return ONLY valid JSON (no markdown fences) with these keys:",
    JSON.stringify({
      isSriLankaItInternship: "boolean (true ONLY if it is an IT/software/tech/design/cyber/data internship or trainee role available in Sri Lanka or Remote from Sri Lanka)",
      reason: "short string explaining decision",
      title: "cleaned job title (max 120 chars)",
      company: "cleaned company name (max 100 chars)",
      category: `one of: ${INTERNSHIP_CATEGORIES.join(", ")}`,
      workMode: `one of: ${WORK_MODES.join(", ")}`,
      location: "city/country e.g. Colombo, Sri Lanka or Remote (Sri Lanka)",
      summary: "concise 1-2 sentence student-friendly summary (max 280 chars)",
      skills: ["up to 8 key technical skills"],
      requirements: ["2-4 concise bullet requirements"],
      stipend: "string or null",
      duration: "string or null (e.g. 6 Months)",
      deadline: "YYYY-MM-DD or null",
    }),
    "",
    `TITLE: ${stripHtml(post.title, 200)}`,
    `COMPANY: ${stripHtml(post.company, 120)}`,
    `LOCATION: ${stripHtml(post.location || "", 120)}`,
    `APPLY_URL: ${post.applyUrl}`,
    `DESCRIPTION: ${stripHtml(post.description || "", 3500)}`,
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { result: fallback, usedGemini: false };
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return { result: fallback, usedGemini: false };
    }

    const parsed = parseGeminiJsonPayload(text);
    if (!parsed) {
      return { result: fallback, usedGemini: false };
    }

    const workMode: WorkMode = WORK_MODES.includes(parsed.workMode as WorkMode)
      ? (parsed.workMode as WorkMode)
      : fallback.workMode;

    const cleanSkills = Array.isArray(parsed.skills)
      ? parsed.skills
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => stripHtml(s, 40))
          .slice(0, 8)
      : fallback.skills;

    const cleanReqs = Array.isArray(parsed.requirements)
      ? parsed.requirements
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => stripHtml(s, 160))
          .slice(0, 5)
      : fallback.requirements;

    const deadline =
      typeof parsed.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.deadline)
        ? parsed.deadline
        : fallback.deadline;

    return {
      usedGemini: true,
      result: {
        isSriLankaItInternship:
          typeof parsed.isSriLankaItInternship === "boolean"
            ? parsed.isSriLankaItInternship
            : fallback.isSriLankaItInternship,
        reason: parsed.reason ? stripHtml(parsed.reason, 200) : fallback.reason,
        title: parsed.title ? stripHtml(parsed.title, 120) : fallback.title,
        company: parsed.company ? stripHtml(parsed.company, 100) : fallback.company,
        category: normalizeCategory(parsed.category, post.title, post.description || ""),
        workMode,
        location: parsed.location ? stripHtml(parsed.location, 80) : fallback.location,
        summary: parsed.summary ? stripHtml(parsed.summary, 350) : fallback.summary,
        skills: cleanSkills.length > 0 ? cleanSkills : fallback.skills,
        requirements: cleanReqs.length > 0 ? cleanReqs : fallback.requirements,
        stipend: parsed.stipend ? stripHtml(parsed.stipend, 60) : fallback.stipend,
        duration: parsed.duration ? stripHtml(parsed.duration, 50) : fallback.duration,
        deadline,
      },
    };
  } catch {
    return { result: fallback, usedGemini: false };
  } finally {
    clearTimeout(timer);
  }
}
