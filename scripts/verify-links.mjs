import fs from "fs";
import path from "path";

const seedFile = path.resolve(process.cwd(), "src/lib/seed-data.ts");
const content = fs.readFileSync(seedFile, "utf8");
const urls = Array.from(
  new Set(
    Array.from(content.matchAll(/applyUrl:\s*"([^"]+)"/g), (m) => m[1])
  )
);

const EXPIRED_PATTERNS = [
  /job (is )?no longer available/i,
  /position has been (filled|closed)/i,
  /this (job|role|vacancy) has expired/i,
  /page not found/i,
  /404 not found/i,
];

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal: controller.signal,
    });
    const text = (await res.text()).slice(0, 20000);
    const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim().slice(0, 80) : "";
    const expiredHit = EXPIRED_PATTERNS.find((re) => re.test(text));
    return {
      url,
      finalUrl: res.url,
      status: res.status,
      ok: res.status >= 200 && res.status < 400,
      expired: Boolean(expiredHit),
      pageTitle,
    };
  } catch (err) {
    return {
      url,
      finalUrl: url,
      status: 0,
      ok: false,
      expired: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

console.log(`Verifying ${urls.length} seed career/apply URLs...\n`);
const results = await Promise.all(urls.map(checkUrl));
let failures = 0;
for (const r of results) {
  const icon = r.ok && !r.expired ? "OK  " : "FAIL";
  if (!r.ok || r.expired) failures++;
  console.log(
    `[${icon}] HTTP ${String(r.status).padStart(3, " ")} | ${r.url}${
      r.finalUrl !== r.url ? ` -> ${r.finalUrl}` : ""
    }${r.pageTitle ? ` | "${r.pageTitle}"` : ""}${r.error ? ` | ERR: ${r.error}` : ""}${
      r.expired ? " | EXPIRED SIGNAL" : ""
    }`
  );
}
console.log(`\nSummary: ${results.length - failures}/${results.length} URLs verified live.`);
process.exit(failures > 0 ? 1 : 0);
