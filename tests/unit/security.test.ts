import { describe, expect, it, beforeEach } from "vitest";
import {
  assertSafeFetchUrl,
  isPrivateOrLocalHost,
  stripHtml,
  submissionSchema,
  validateExternalUrl,
} from "@/lib/security";
import { checkRateLimit, resetRateLimiter } from "@/lib/rate-limit";
import {
  createSessionToken,
  verifyAdminPassword,
  verifySessionToken,
} from "@/lib/auth";

describe("Security utilities", () => {
  it("strips HTML tags and script payloads to prevent XSS", () => {
    const dirty = `<b>Intern</b><script>alert("xss")</script> &amp; React`;
    expect(stripHtml(dirty)).toBe("Intern & React");
  });

  it("validates public HTTP/HTTPS apply URLs and blocks dangerous schemes", () => {
    expect(validateExternalUrl("https://wso2.com/careers/intern").valid).toBe(true);
    expect(validateExternalUrl("http://topjobs.lk/applicant/vacancy").valid).toBe(true);

    expect(validateExternalUrl("javascript:alert(1)").valid).toBe(false);
    expect(validateExternalUrl("data:text/html,<script>alert(1)</script>").valid).toBe(false);
    expect(validateExternalUrl("file:///etc/passwd").valid).toBe(false);
    expect(validateExternalUrl("https://user:pass@example.com").valid).toBe(false);
  });

  it("blocks SSRF private, loopback, and metadata hostnames", () => {
    const blockedHosts = [
      "localhost",
      "127.0.0.1",
      "10.0.0.5",
      "172.16.0.1",
      "192.168.1.10",
      "169.254.169.254",
      "::1",
      "service.internal",
      "printer.local",
    ];
    for (const host of blockedHosts) {
      expect(isPrivateOrLocalHost(host)).toBe(true);
    }

    expect(() => assertSafeFetchUrl("http://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => assertSafeFetchUrl("https://127.0.0.1/admin")).toThrow();
    expect(() => assertSafeFetchUrl("http://example.com/feed")).toThrow();
    expect(assertSafeFetchUrl("https://boards-api.greenhouse.io/v1/boards/wso2/jobs").hostname).toBe(
      "boards-api.greenhouse.io"
    );
  });

  it("sanitizes and validates community submission payloads via Zod", () => {
    const valid = submissionSchema.safeParse({
      title: "<b>React Developer Intern</b>",
      company: "Colombo Tech Labs",
      category: "Frontend",
      workMode: "Hybrid",
      location: "Colombo, Sri Lanka",
      sourcePlatform: "LinkedIn",
      applyUrl: "https://linkedin.com/jobs/view/123456",
      summary: "Work with React and TypeScript building modern web dashboards for Sri Lankan clients.",
      skills: ["React", "TypeScript"],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.title).toBe("React Developer Intern");
    }

    const badUrl = submissionSchema.safeParse({
      title: "QA Intern",
      company: "TestCo",
      category: "QA & Automation",
      workMode: "Remote",
      location: "Sri Lanka",
      sourcePlatform: "Community",
      applyUrl: "javascript:alert(document.cookie)",
      summary: "This has a malicious URL that must be rejected by Zod schema.",
    });
    expect(badUrl.success).toBe(false);
  });
});

describe("Rate limiter", () => {
  beforeEach(() => {
    resetRateLimiter("test-ns");
  });

  it("allows requests up to limit and blocks subsequent calls until window expires", () => {
    const cfg = { namespace: "test-ns", limit: 3, windowMs: 10_000 };
    const t0 = 1_000_000;

    expect(checkRateLimit("1.2.3.4", cfg, t0).allowed).toBe(true);
    expect(checkRateLimit("1.2.3.4", cfg, t0 + 100).allowed).toBe(true);
    expect(checkRateLimit("1.2.3.4", cfg, t0 + 200).allowed).toBe(true);

    const blocked = checkRateLimit("1.2.3.4", cfg, t0 + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP is unaffected
    expect(checkRateLimit("5.6.7.8", cfg, t0 + 300).allowed).toBe(true);

    // After window passes, original IP is allowed again
    expect(checkRateLimit("1.2.3.4", cfg, t0 + 11_000).allowed).toBe(true);
  });
});

describe("Admin authentication & signed sessions", () => {
  it("verifies passwords with timing-safe comparison and detects tampered or expired tokens", () => {
    process.env.ADMIN_SECRET = "super-secret-qa-pass";

    expect(verifyAdminPassword("super-secret-qa-pass")).toBe(true);
    expect(verifyAdminPassword("wrong-password")).toBe(false);

    const now = 2_000_000;
    const token = createSessionToken(now);
    expect(verifySessionToken(token, now + 1000)).toBe(true);

    // Tampered signature must fail
    const tampered = `${token.slice(0, -2)}ff`;
    expect(verifySessionToken(tampered, now + 1000)).toBe(false);

    // Expired token must fail
    const expiredCheckTime = now + 1000 * 60 * 60 * 24;
    expect(verifySessionToken(token, expiredCheckTime)).toBe(false);
  });
});
