import { test, expect } from "@playwright/test";

const ADMIN_PASS = process.env.ADMIN_SECRET || "qa-test-admin-secret-2027";

test.describe("InternLK Full Site QA, Security & Mobile Responsiveness", () => {
  test("Homepage loads cleanly with HTTP security headers and zero console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    // Verify hardened HTTP security headers
    const headers = response?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-powered-by"]).toBeUndefined();

    // Verify hero, auto-sync badge & cards render
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Launch Your Sri Lankan"
    );
    await expect(page.getByTestId("autosync-badge")).toContainText("24h");
    const cards = page.getByTestId("internship-card");
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThanOrEqual(6);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("Search, filters, detail modal, external apply security, and saved bookmarks work", async ({
    page,
  }) => {
    await page.goto("/");

    // Search for Sysco LABS
    await page.getByTestId("search-input").fill("Sysco LABS");
    await expect(page.getByTestId("internship-card")).toHaveCount(1);
    await expect(page.getByTestId("internship-card").first()).toContainText("Sysco LABS");
    await expect(page.getByTestId("verified-live-pill").first()).toBeVisible();

    // Open details modal and verify safe external apply link
    await page.getByRole("button", { name: "Details" }).first().click();
    const modal = page.getByTestId("internship-detail-modal");
    await expect(modal).toBeVisible();

    const applyBtn = page.getByTestId("modal-apply-button");
    const href = await applyBtn.getAttribute("href");
    expect(href).toMatch(/^https:\/\//);
    expect(await applyBtn.getAttribute("target")).toBe("_blank");
    expect(await applyBtn.getAttribute("rel")).toContain("noopener");
    expect(await applyBtn.getAttribute("rel")).toContain("noreferrer");

    // Close modal
    await page.getByRole("button", { name: "Close details" }).click();
    await expect(modal).toBeHidden();

    // Bookmark internship and verify persistence across reload
    await page.getByTestId("save-btn-int_sysco_fs_03").click();
    await page.reload();
    await page.getByTestId("saved-only-toggle").click();
    await expect(page.getByTestId("internship-card")).toHaveCount(1);
    await expect(page.getByTestId("internship-card").first()).toContainText("Sysco LABS");
  });

  test("Mobile responsiveness QA (375x812 viewport): no horizontal overflow & drawers work", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    // Check zero horizontal overflow
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);

    // Mobile navbar drawer opens cleanly
    await page.getByTestId("mobile-menu-toggle").click();
    await expect(page.getByTestId("mobile-nav-drawer")).toBeVisible();
    await page.getByTestId("mobile-menu-toggle").click();
    await expect(page.getByTestId("mobile-nav-drawer")).toBeHidden();

    // Mobile filter drawer opens cleanly
    await page.getByTestId("mobile-filter-trigger").click();
    await expect(page.getByTestId("mobile-filter-drawer")).toBeVisible();
    await page.getByRole("button", { name: "Show Results" }).click();
    await expect(page.getByTestId("mobile-filter-drawer")).toBeHidden();
  });

  test("Submission security validation + Admin auth & moderation end-to-end flow", async ({
    page,
    request,
  }) => {
    // 1. Unauthenticated admin & cron APIs must return 401
    const unauthRes = await request.get("/api/admin/internships");
    expect(unauthRes.status()).toBe(401);

    const unauthVerify = await request.post("/api/admin/verify-links");
    expect(unauthVerify.status()).toBe(401);

    const unauthCron = await request.get("/api/cron/sync");
    expect(unauthCron.status()).toBe(401);

    const badCron = await request.get("/api/cron/sync", {
      headers: { Authorization: "Bearer wrong-cron-token" },
    });
    expect(badCron.status()).toBe(401);

    // Verify /api/health reports 24-hour auto-sync status safely
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.autoSync.intervalHours).toBe(24);
    expect(typeof healthJson.autoSync.nextSyncAt).toBe("string");

    // 2. Submit page rejects malicious javascript: URL
    await page.goto("/submit");
    await page.locator("#sub-title").fill("QA Security Intern");
    await page.locator("#sub-company").fill("Colombo QA Works");
    await page.locator("#sub-apply-url").fill("javascript:alert(1)");
    await page
      .locator("#sub-summary")
      .fill("Automated security and QA internship role in Colombo Sri Lanka.");
    await page.getByTestId("submit-internship-btn").click();
    await expect(page.getByTestId("applyUrl-error")).toBeVisible();

    // 3. Submit a valid internship
    const uniqueTitle = `Playwright QA Intern ${Date.now()}`;
    await page.locator("#sub-title").fill(uniqueTitle);
    await page.locator("#sub-company").fill("Serendib Tech");
    await page.locator("#sub-apply-url").fill("https://serendibtech.lk/careers/qa-intern");
    await page
      .locator("#sub-summary")
      .fill("Join our engineering squad in Colombo building Playwright E2E and API test suites.");
    await page.getByTestId("submit-internship-btn").click();
    await expect(page.getByTestId("submission-success")).toBeVisible();

    // 4. Admin login rejects wrong password
    await page.goto("/admin");
    await page.locator("#admin-password").fill("wrong-password-123");
    await page.getByTestId("admin-login-btn").click();
    await expect(page.getByTestId("admin-login-error")).toBeVisible();

    // 5. Admin login succeeds with valid secret and approves the pending submission
    await page.locator("#admin-password").fill(ADMIN_PASS);
    await page.getByTestId("admin-login-btn").click();
    await expect(page.getByRole("heading", { name: "Admin & Aggregator Console" })).toBeVisible();
    await expect(page.getByTestId("admin-autosync-card")).toContainText("Every 24h");
    await expect(page.getByText(uniqueTitle)).toBeVisible();

    const approveBtn = page
      .locator('[data-testid^="pending-item-"]', { hasText: uniqueTitle })
      .locator('[data-testid^="approve-btn-"]');
    await approveBtn.click();

    // 6. Newly approved internship now appears on the public homepage
    await page.goto("/");
    await page.getByTestId("search-input").fill(uniqueTitle);
    await expect(page.getByTestId("internship-card")).toHaveCount(1);
    await expect(page.getByTestId("internship-card").first()).toContainText("Serendib Tech");
  });
});
