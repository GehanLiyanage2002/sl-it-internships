import { NextRequest, NextResponse } from "next/server";
import {
  attachAdminSessionCookie,
  clearAdminSessionCookie,
  isAdminAuthenticated,
  verifyAdminPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitedResponse } from "@/lib/rate-limit";
import { adminLoginSchema } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: isAdminAuthenticated(req),
  });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip, {
    namespace: "admin-login",
    limit: 10,
    windowMs: 5 * 60_000,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(rl.retryAfterSeconds);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Password is required." }, { status: 400 });
  }

  if (!verifyAdminPassword(parsed.data.password)) {
    return NextResponse.json({ error: "Invalid admin credentials." }, { status: 401 });
  }

  const res = NextResponse.json({ authenticated: true });
  attachAdminSessionCookie(res, req);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  clearAdminSessionCookie(res);
  return res;
}
