import "server-only";
import { Redis } from "@upstash/redis";
import { env } from "./env";

let r: Redis | undefined;
export function redis() {
  if (!r) {
    const e = env();
    r = new Redis({ url: e.UPSTASH_REDIS_REST_URL, token: e.UPSTASH_REDIS_REST_TOKEN });
  }
  return r;
}
