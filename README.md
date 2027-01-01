# InternLK — Sri Lanka IT Internship Hub

**InternLK** is a modern, secure, mobile-responsive web application that aggregates IT internship opportunities across Sri Lanka (company career portals, ATS boards, local job portals, LinkedIn/Google Jobs, and community submissions) into one clean platform—allowing students and fresh graduates to search, filter, bookmark, and redirect safely to the original site to apply.

---

## Key Features

- **Unified Sri Lanka IT Internship Board:** Search by role, company, city, or tech stack, with instant filters for IT Specialization, Work Mode (`Remote`, `Hybrid`, `Onsite`), Job Source, Location, and Sort (`Newest`, `Closing Soon`, `Most Applied`).
- **Direct Official Apply Redirect:** InternLK never holds CVs or charges fees—every listing links directly to the original employer/source page (`https://` validated, `target="_blank" rel="noopener noreferrer"`).
- **Live Link Availability & Trusted-Domain Verification:** Every job posting URL is checked for live HTTP availability, expired/closed job notices, and trusted Sri Lankan employer / ATS domains (`topjobs.lk`, `rooster.jobs`, `smartrecruiters.com`, `.lk` company sites, etc.). Broken 404 or past-deadline listings are automatically archived during every 24-hour sync or via the Admin **"Verify All Links"** audit tool.
- **24-Hour Automatic Job Updates:**
  - Built-in Next.js server instrumentation scheduler (`src/instrumentation.ts`) automatically fetches newly published Sri Lanka IT internships every **24 hours**, deduplicates existing listings, and logs sync history.
  - Pre-configured Vercel Cron (`vercel.json`) calling `GET /api/cron/sync` daily at `02:00 UTC` (7:30 AM Sri Lanka Time).
- **Google Gemini AI Classification & Auto-Fill:** Uses `gemini-2.5-flash` (when `GEMINI_API_KEY` is configured) to verify Sri Lanka IT internships, categorize roles, extract skills/stipends/deadlines, and power the **AI Smart Auto-Fill** on `/submit`—with a deterministic rule-based fallback out of the box.
- **Community Submission & Admin Moderation (`/submit` & `/admin`):** Companies or students can submit internship links into a moderated review queue before they go live.
- **Mobile-First Responsive Design:** Touch-friendly filter drawer, mobile navigation drawer, persistent `localStorage` bookmarks, and verified zero horizontal overflow on mobile (`375×812`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript |
| **Styling & Icons** | Tailwind CSS v4, Lucide React |
| **Database** | Built-in Node.js SQLite (`node:sqlite`, parameterized prepared statements, WAL mode) |
| **AI Parsing** | Google Gemini API (`gemini-2.5-flash`) + deterministic fallback classifier |
| **Validation & Security** | Zod, CSP & hardened HTTP headers, SSRF guard, sliding-window rate limiter, HMAC-SHA256 signed `HttpOnly` sessions |
| **QA & Testing** | Vitest (unit, security, scheduler & DB tests) + Playwright (E2E, security headers & mobile responsive QA) |

---

## Security Highlights

- **Hardened HTTP Headers (`next.config.ts`):** `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `X-Powered-By` disabled.
- **XSS & SQL Injection Protection:** HTML/script sanitization on all text inputs, Zod schema validation on every API route, and 100% parameterized SQLite queries.
- **Safe Redirects & SSRF Protection:** External apply URLs strictly require public `http://` or `https://` domains (blocking `javascript:`, `data:`, `file:`, and embedded credentials). Server-side fetchers block loopback, private RFC1918, and cloud metadata IPs.
- **Authentication & Abuse Prevention:** Timing-safe secret checks (`crypto.timingSafeEqual`), HMAC-signed `HttpOnly`/`SameSite=Strict` admin cookies, Bearer `CRON_SECRET` protection on `/api/cron/sync`, sliding-window per-IP rate limiting, and honeypot spam protection on `/submit`.

---

## Getting Started

### Prerequisites
- **Node.js 22.15+ / 24+** (uses built-in `node:sqlite`)
- **npm 10+**

### 1. Clone & Install
```bash
git clone https://github.com/GehanLiyanage2002/sl-it-internships.git
cd sl-it-internships
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Recommended | Google AI Studio API key (`https://aistudio.google.com/apikey`) for Gemini AI classification & form auto-fill |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-2.5-flash` |
| `ADMIN_SECRET` | Recommended | Strong password to access `/admin` |
| `CRON_SECRET` | Recommended | Bearer token protecting `GET/POST /api/cron/sync` |
| `SYNC_INTERVAL_HOURS` | Optional | Auto-sync interval in hours (defaults to `24`) |
| `JSEARCH_API_KEY` | Optional | RapidAPI JSearch key to pull LinkedIn & Google Jobs listings automatically |
| `EXTRA_RSS_FEEDS` | Optional | Comma-separated public HTTPS RSS job feed URLs |
| `DATABASE_PATH` | Optional | SQLite database file path (defaults to `./data/internlk.db`) |

### 3. Run Locally
```bash
npm run dev
```
- Public Portal: `http://localhost:3000`
- Submit Listing: `http://localhost:3000/submit`
- Admin & Sync Console: `http://localhost:3000/admin`

---

## Automated QA & Testing

Run the full verification pipeline (TypeScript check + Vitest unit/security/scheduler/DB tests + production Next.js build + Playwright E2E/mobile QA):
```bash
npm run qa
```

Individual commands:
```bash
npm run typecheck   # TypeScript strict validation
npm test            # Vitest unit, security, aggregator, scheduler & DB tests
npm run build       # Production Next.js build + ESLint
npm run test:e2e    # Playwright E2E, security headers, mobile (375x812) & admin flow QA
npm run verify:links # Live HTTP check against every seeded job & career portal URL
```

---

## Automatic 24-Hour Job Updates

- **Local / Self-Hosted Server:** Starts automatically on boot via `src/instrumentation.ts` and checks every 15 minutes whether 24 hours have passed since the last recorded sync in SQLite.
- **Vercel Deployment:** `vercel.json` is pre-configured to invoke `/api/cron/sync` daily at `02:00 UTC`. Set `CRON_SECRET` in your Vercel project environment variables.
- **External Cron / GitHub Actions:** Trigger manually or on a schedule with:
  ```bash
  curl -X POST https://your-domain.com/api/cron/sync \
    -H "Authorization: Bearer YOUR_CRON_SECRET"
  ```

---

## License

MIT
