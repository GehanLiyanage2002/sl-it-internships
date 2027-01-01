import { NextRequest, NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
}

const stores = new Map<string, Map<string, Bucket>>();

export interface RateLimitConfig {
  namespace: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  now = Date.now()
): RateLimitResult {
  let nsStore = stores.get(config.namespace);
  if (!nsStore) {
    nsStore = new Map<string, Bucket>();
    stores.set(config.namespace, nsStore);
  }

  const cutoff = now - config.windowMs;
  const bucket = nsStore.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= config.limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + config.windowMs - now) / 1000)
    );
    nsStore.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  nsStore.set(key, bucket);

  // Opportunistic cleanup so memory stays bounded
  if (nsStore.size > 2000) {
    for (const [k, b] of nsStore.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) {
        nsStore.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, config.limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimiter(namespace?: string): void {
  if (namespace) {
    stores.delete(namespace);
  } else {
    stores.clear();
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function rateLimitedResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    {
      error: "Too many requests. Please wait a moment and try again.",
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}
