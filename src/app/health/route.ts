import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";
import { redis } from "@/lib/redis";

export const dynamic = "force-dynamic";
/** Uptime probe: checks Postgres and Redis. Reveals no data. */
export async function GET() {
  const [db, cache] = await Promise.allSettled([admin().from("settings").select("id").eq("id", 1).single(), redis().ping()]);
  const ok = db.status === "fulfilled" && !db.value.error;
  const rok = cache.status === "fulfilled";
  return NextResponse.json({ ok: ok && rok, db: ok, redis: rok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
