import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const PORT = Number(process.env.QA_PORT || 3105);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = path.resolve(process.cwd(), "data", "qa-test.db");

// Clean previous QA DB for deterministic test runs
for (const suffix of ["", "-shm", "-wal"]) {
  const file = `${DB_PATH}${suffix}`;
  if (fs.existsSync(file)) {
    try {
      fs.unlinkSync(file);
    } catch {
      // ignore if locked
    }
  }
}

const server = spawn(
  process.execPath,
  [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", String(PORT), "-H", "127.0.0.1"],
  {
    env: {
      ...process.env,
      PORT: String(PORT),
      ADMIN_SECRET: process.env.ADMIN_SECRET || "qa-test-admin-secret-2027",
      CRON_SECRET: process.env.CRON_SECRET || "qa-test-cron-secret-2027",
      DISABLE_AUTO_SYNC: "true",
      VERIFY_SUBMISSION_URLS: "false",
      DATABASE_PATH: DB_PATH,
    },
    stdio: "pipe",
  }
);

function killServerTree() {
  if (!server.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      server.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
}

async function waitForServer(timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Timed out waiting for Next.js server to start.");
}

try {
  await waitForServer();

  const pw = spawn(
    process.execPath,
    [path.resolve("node_modules/@playwright/test/cli.js"), "test", ...process.argv.slice(2)],
    {
      env: {
        ...process.env,
        QA_BASE_URL: BASE_URL,
        ADMIN_SECRET: process.env.ADMIN_SECRET || "qa-test-admin-secret-2027",
      },
      stdio: "inherit",
    }
  );

  const exitCode = await new Promise((resolve) => {
    pw.on("exit", (code) => resolve(code ?? 1));
  });

  killServerTree();
  process.exit(exitCode);
} catch (err) {
  console.error(err);
  killServerTree();
  process.exit(1);
}
