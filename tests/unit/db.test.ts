import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  closeDbForTests,
  createSubmission,
  deleteInternship,
  getInternshipById,
  incrementInternshipClicks,
  listInternships,
  updateInternshipAdmin,
} from "@/lib/db";

describe("SQLite Internship Repository", () => {
  beforeEach(() => {
    process.env.DATABASE_PATH = ":memory:";
    closeDbForTests();
  });

  afterEach(() => {
    closeDbForTests();
  });

  it("seeds initial Sri Lanka IT internships and supports search & filtering", () => {
    const all = listInternships({ page: 1, pageSize: 20 });
    expect(all.total).toBeGreaterThanOrEqual(15);
    expect(all.stats.activeCount).toBe(all.total);

    const qaOnly = listInternships({ category: "QA & Automation" });
    expect(qaOnly.items.length).toBeGreaterThan(0);
    expect(qaOnly.items.every((i) => i.category === "QA & Automation")).toBe(true);

    const remoteOnly = listInternships({ workMode: "Remote" });
    expect(remoteOnly.items.length).toBeGreaterThan(0);
    expect(remoteOnly.items.every((i) => i.workMode === "Remote")).toBe(true);

    const syscoSearch = listInternships({ q: "Sysco LABS" });
    expect(syscoSearch.items.some((i) => i.company.includes("Sysco LABS"))).toBe(true);
  });

  it("safely handles SQL injection payloads in search input", () => {
    const injected = listInternships({ q: "' OR '1'='1; DROP TABLE internships; --" });
    expect(injected.items).toHaveLength(0);

    // Table must remain intact
    const after = listInternships({});
    expect(after.total).toBeGreaterThan(10);
  });

  it("tracks outbound apply clicks accurately", () => {
    const first = listInternships({ pageSize: 1 }).items[0];
    const initialClicks = first.clicks;

    const tracked = incrementInternshipClicks(first.id);
    expect(tracked).not.toBeNull();
    expect(tracked?.clicks).toBe(initialClicks + 1);
    expect(tracked?.applyUrl).toBe(first.applyUrl);
  });

  it("handles submission moderation lifecycle and deduplication", () => {
    const { internship, duplicate } = createSubmission({
      title: "Cloud Security Intern",
      company: "Lanka Cyber Shield",
      category: "Cybersecurity",
      workMode: "Hybrid",
      location: "Colombo 04, Sri Lanka",
      sourcePlatform: "Community",
      applyUrl: "https://lankacybershield.lk/careers/intern",
      summary: "Assist our security engineering team with cloud posture reviews and OWASP testing.",
      skills: ["OWASP", "AWS", "Linux"],
      status: "pending",
    });

    expect(duplicate).toBe(false);
    expect(internship.status).toBe("pending");

    // Duplicate submission is detected
    const dupRes = createSubmission({
      title: "Cloud Security Intern",
      company: "Lanka Cyber Shield",
      category: "Cybersecurity",
      workMode: "Hybrid",
      location: "Colombo 04, Sri Lanka",
      sourcePlatform: "Community",
      applyUrl: "https://lankacybershield.lk/careers/intern",
      summary: "Duplicate listing test.",
      status: "pending",
    });
    expect(dupRes.duplicate).toBe(true);

    // Pending listing must NOT appear in public list
    const beforeApprove = listInternships({ q: "Lanka Cyber Shield" });
    expect(beforeApprove.total).toBe(0);

    // Admin approves listing -> appears in public list
    const approved = updateInternshipAdmin(internship.id, { status: "active" });
    expect(approved?.status).toBe("active");
    expect(approved?.verified).toBe(true);

    const afterApprove = listInternships({ q: "Lanka Cyber Shield" });
    expect(afterApprove.total).toBe(1);

    // Admin deletes listing
    expect(deleteInternship(internship.id)).toBe(true);
    expect(getInternshipById(internship.id)).toBeNull();
  });
});
