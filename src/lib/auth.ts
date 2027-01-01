import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "internlk_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function getAdminSecret(): string {
  return process.env.ADMIN_SECRET || "internlk-dev-admin-2027";
}

function getSigningKey(): Buffer {
  const base = process.env.SESSION_SECRET || getAdminSecret();
  return crypto.createHash("sha256").update(`internlk-session-key:${base}`).digest();
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminSecret();
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(now = Date.now()): string {
  const expiresAt = now + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${expiresAt}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expiresStr, nonce, providedSig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt < now || !nonce || !providedSig) {
    return false;
  }

  const payload = `${expiresStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("hex");

  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function isAdminAuthenticated(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(cookieToken);
}

export function attachAdminSessionCookie(res: NextResponse, req?: NextRequest): void {
  const token = createSessionToken();
  const isHttps =
    req?.headers.get("x-forwarded-proto") === "https" ||
    req?.nextUrl.protocol === "https:";
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(isHttps),
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearAdminSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export function getCronSecret(): string {
  return process.env.CRON_SECRET || getAdminSecret();
}

export function verifyCronSecret(candidate: string | null | undefined): boolean {
  if (!candidate) return false;
  const expected = getCronSecret();
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function isCronAuthorized(req: NextRequest): boolean {
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (verifyCronSecret(token)) return true;
  }
  const headerToken = req.headers.get("x-cron-secret")?.trim();
  if (headerToken && verifyCronSecret(headerToken)) {
    return true;
  }
  return false;
}
