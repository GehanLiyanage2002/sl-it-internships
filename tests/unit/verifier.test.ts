import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  detectExpiredJobPage,
  isDeadlineExpired,
  isTrustedJobDomain,
  verifyJobLinkLive,
} from "@/lib/aggregator/verifier";
import { verifyAllActiveInternships } from "@/lib/aggregator/sync";
import { closeDbForTests, createSubmission, getInternshipById } from "@/lib/db";

describe("Trusted Domain & Live Link Availability Verifier", () => {
  it("recognizes trusted Sri Lankan employer and job board domains", () => {
    expect(isTrustedJobDomain("https://www.topjobs.lk/employer/JobAdvertismentServlet?jc=123")).toBe(
      true
    );
    expect(isTrustedJobDomain("https://syscolabs.lk/careers")).toBe(true);
    expect(isTrustedJobDomain("https://careers.smartrecruiters.com/IFS1")).toBe(true);
    expect(isTrustedJobDomain("https://rootcode.ai/careers")).toBe(true);
    expect(isTrustedJobDomain("https://rooster.jobs/jobs/123")).toBe(true);
    expect(isTrustedJobDomain("https://anycompany.lk/careers")).toBe(true);

    expect(isTrustedJobDomain("https://random-unverified-scam-site.xyz/apply")).toBe(false);
    expect(isTrustedJobDomain("javascript:alert(1)")).toBe(false);
  });

  it("detects expired/closed job pages and past deadlines", () => {
    expect(detectExpiredJobPage("<h1>This job is no longer available</h1>")).toBe(true);
    expect(detectExpiredJobPage("<p>Sorry, this position has been filled.</p>")).toBe(true);
    expect(detectExpiredJobPage("<title>404 Page Not Found</title>")).toBe(true);
    expect(
      detectExpiredJobPage("<title>Careers | Sysco LABS</title><p>Apply for Software Intern</p>")
    ).toBe(false);

    const now = Date.parse("2027-01-10T12:00:00.000Z");
    expect(isDeadlineExpired("2027-01-05", now)).toBe(true);
    expect(isDeadlineExpired("2027-01-10", now)).toBe(false);
    expect(isDeadlineExpired("2027-01-20", now)).toBe(false);
    expect(isDeadlineExpired(null, now)).toBe(false);
  });

  it("verifies live HTTP 200, flags 404/expired pages, and blocks SSRF links", async () => {
    const okFetch = (async () =>
      new Response("<html><title>Careers at 99x</title><body>Open intern roles</body></html>", {
        status: 200,
      })) as unknown as typeof fetch;

    const okResult = await verifyJobLinkLive("https://99x.io/careers", { fetchImpl: okFetch });
    expect(okResult.available).toBe(true);
    expect(okResult.trustedDomain).toBe(true);
    expect(okResult.httpStatus).toBe(200);

    const notFoundFetch = (async () =>
      new Response("Not Found", { status: 404 })) as unknown as typeof fetch;
    const deadResult = await verifyJobLinkLive("https://99x.io/careers/old-job", {
      fetchImpl: notFoundFetch,
    });
    expect(deadResult.available).toBe(false);
    expect(deadResult.expiredSignal).toBe(true);
    expect(deadResult.httpStatus).toBe(404);

    const closedFetch = (async () =>
      new Response("<html><body>This vacancy has closed. No longer accepting applications.</body></html>", {
        status: 200,
      })) as unknown as typeof fetch;
    const closedResult = await verifyJobLinkLive("https://rooster.jobs/closed-role", {
      fetchImpl: closedFetch,
    });
    expect(closedResult.available).toBe(false);
    expect(closedResult.expiredSignal).toBe(true);

    const ssrfResult = await verifyJobLinkLive("https://127.0.0.1/secret", { fetchImpl: okFetch });
    expect(ssrfResult.available).toBe(false);
    expect(ssrfResult.httpStatus).toBe(0);
  });

  describe("Auto-archiving broken listings during active link audit", () => {
    beforeEach(() => {
      process.env.DATABASE_PATH = ":memory:";
      closeDbForTests();
    });

    afterEach(() => {
      closeDbForTests();
    });

    it("automatically archives 404 listings while keeping live 200 listings active", async () => {
      const { internship: broken } = createSubmission({
        title: "Expired QA Intern",
        company: "BrokenLink Corp",
        category: "QA & Automation",
        workMode: "Hybrid",
        location: "Colombo, Sri Lanka",
        sourcePlatform: "Company Careers",
        applyUrl: "https://brokenlink.lk/careers/deleted-job",
        summary: "This link will return 404 during audit and must be auto-archived.",
        status: "active",
        verified: true,
      });

      const mockFetch = (async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("brokenlink.lk")) {
          return new Response("Not Found", { status: 404 });
        }
        return new Response("<html><title>Careers</title><body>Active opening</body></html>", {
          status: 200,
        });
      }) as unknown as typeof fetch;

      const report = await verifyAllActiveInternships(mockFetch);
      expect(report.checked).toBeGreaterThanOrEqual(10);
      expect(report.archivedBroken).toBe(1);
      expect(report.verifiedLive).toBeGreaterThanOrEqual(10);

      const updatedBroken = getInternshipById(broken.id);
      expect(updatedBroken?.status).toBe("archived");
      expect(updatedBroken?.httpStatus).toBe(404);
    });
  });
});
