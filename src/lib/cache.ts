import "server-only";
import { redis } from "./redis";

/** Small read-through cache on Upstash. Any Redis failure silently falls back to computing live. */
export async function cached<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
  try {
    const hit = await redis().get<T>(key);
    if (hit !== null && hit !== undefined) return hit;
  } catch (e) { console.error("[cache] get failed", e); }
  const value = await fn();
  try { await redis().set(key, value, { ex: ttlSeconds }); } catch (e) { console.error("[cache] set failed", e); }
  return value;
}

export async function bust(...keys: string[]) {
  try { if (keys.length) await redis().del(...keys); } catch (e) { console.error("[cache] del failed", e); }
}
export const DASH_ROLES = ["admin", "director", "kitchen", "frontdesk", "accountant", "donor", "volunteer"] as const;
export const bustDashboards = () => bust(...DASH_ROLES.map((r) => `dash:v3:${r}`));
export const slotsKey = (date: string) => `slots:v1:${date}`;

/** One-shot guard (SET NX). Returns true the first time a key is seen within `ttl` seconds. */
export async function once(key: string, ttlSeconds: number): Promise<boolean> {
  try {
    return (await redis().set(key, "1", { nx: true, ex: ttlSeconds })) === "OK";
  } catch (e) { console.error("[idempotency] redis unavailable", e); return true; }
}
