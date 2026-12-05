import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./redis";

type Name = "login" | "publicBook" | "publicCheckin" | "publicSlots" | "export" | "writes";
const CFG: Record<Name, [number, `${number} ${"s" | "m" | "h"}`]> = {
  login:         [8, "10 m"],    // per IP+email: slows password guessing
  publicBook:    [5, "10 m"],    // per IP: stops slot-hoarding and spam
  publicCheckin: [10, "10 m"],
  publicSlots:   [60, "1 m"],
  export:        [10, "1 m"],
  writes:        [120, "1 m"],   // per user, all server actions
};
const cache = new Map<Name, Ratelimit>();
const get = (n: Name) => {
  let l = cache.get(n);
  if (!l) {
    const [max, win] = CFG[n];
    l = new Ratelimit({ redis: redis(), limiter: Ratelimit.slidingWindow(max, win), prefix: `rl:${n}`, analytics: false });
    cache.set(n, l);
  }
  return l;
};

export type LimitResult = { ok: boolean; retryAfter: number };

/**
 * Fails OPEN if Redis is unreachable (an outage must not stop a kitchen from logging meals);
 * database constraints remain the hard guarantee for integrity.
 */
export async function limit(name: Name, key: string): Promise<LimitResult> {
  try {
    const r = await get(name).limit(key);
    return { ok: r.success, retryAfter: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
  } catch (e) {
    console.error(`[ratelimit:${name}] redis unavailable, failing open`, e);
    return { ok: true, retryAfter: 0 };
  }
}

export function clientIp(h: Headers): string {
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
