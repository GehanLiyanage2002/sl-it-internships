import { describe, expect, it } from "vitest";
import { classifyWithRules, extractSkills } from "@/lib/aggregator/classifier";
import { classifyJobPosting, parseGeminiJsonPayload } from "@/lib/aggregator/gemini";

describe("Job Aggregator Classifier & Gemini Parser", () => {
  it("accepts genuine Sri Lanka IT internships and detects category, workMode & skills", () => {
    const result = classifyWithRules({
      title: "QA & Test Automation Intern",
      company: "Colombo Digital Labs",
      location: "Colombo, Sri Lanka (Hybrid)",
      description:
        "Join our QA team for a 6 months paid internship (LKR 50,000 / month). You will write Playwright and TypeScript tests and verify REST APIs with Postman.",
      applyUrl: "https://colombodigital.lk/careers/qa-intern",
      sourcePlatform: "Company Careers",
    });

    expect(result.isSriLankaItInternship).toBe(true);
    expect(result.category).toBe("QA & Automation");
    expect(result.workMode).toBe("Hybrid");
    expect(result.skills).toContain("Playwright");
    expect(result.skills).toContain("TypeScript");
    expect(result.stipend).toContain("LKR 50,000");
  });

  it("rejects senior roles, non-IT roles, and non-Sri Lanka roles", () => {
    const senior = classifyWithRules({
      title: "Senior Software Engineer",
      company: "WSO2",
      location: "Colombo, Sri Lanka",
      description: "Lead architecture for cloud services.",
      applyUrl: "https://wso2.com/careers/senior",
      sourcePlatform: "Company Careers",
    });
    expect(senior.isSriLankaItInternship).toBe(false);

    const nonIt = classifyWithRules({
      title: "Accounting & Finance Intern",
      company: "Ceylon Holdings",
      location: "Colombo, Sri Lanka",
      description: "Assist with bookkeeping, payroll, and audit vouchers.",
      applyUrl: "https://ceylonholdings.com/careers/finance-intern",
      sourcePlatform: "TopJobs",
    });
    expect(nonIt.isSriLankaItInternship).toBe(false);

    const abroad = classifyWithRules({
      title: "Software Engineering Intern",
      company: "London Tech Ltd",
      location: "London, United Kingdom",
      description: "Onsite internship in central London working with Python.",
      applyUrl: "https://londontech.co.uk/jobs/intern",
      sourcePlatform: "Greenhouse",
    });
    expect(abroad.isSriLankaItInternship).toBe(false);
  });

  it("extracts key IT skills without duplicates", () => {
    const skills = extractSkills(
      "Build React, Next.js, TypeScript, Node.js, Docker, and PostgreSQL apps on AWS."
    );
    expect(skills).toEqual(
      expect.arrayContaining(["React", "Next.js", "TypeScript", "Node.js", "Docker", "PostgreSQL", "AWS"])
    );
  });

  it("parses Gemini JSON payloads even when wrapped in markdown code fences", () => {
    const parsed = parseGeminiJsonPayload(
      '```json\n{"isSriLankaItInternship": true, "category": "Data & AI", "skills": ["Python", "SQL"]}\n```'
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.isSriLankaItInternship).toBe(true);
    expect(parsed?.category).toBe("Data & AI");
  });

  it("falls back cleanly to rule-based parser when GEMINI_API_KEY is unset", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const { result, usedGemini } = await classifyJobPosting({
        title: "Flutter Mobile Developer Intern",
        company: "Kandy App Studio",
        location: "Remote (Sri Lanka)",
        description: "Work remotely building Flutter and Firebase apps.",
        applyUrl: "https://kandyapps.lk/careers",
        sourcePlatform: "Rooster",
      });
      expect(usedGemini).toBe(false);
      expect(result.isSriLankaItInternship).toBe(true);
      expect(result.category).toBe("Mobile Development");
      expect(result.workMode).toBe("Remote");
    } finally {
      if (prevKey) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
