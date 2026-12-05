import { Receiver } from "@upstash/qstash";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { admin } from "@/lib/supabase/admin";
import { buildDigest } from "@/lib/digest";
import { bustDashboards } from "@/lib/cache";
import { todayIST } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * Triggered daily by an Upstash QStash schedule (see scripts/setup-qstash.ts).
 * The signature check means only QStash can call it. Anyone else gets 401.
 */
export async function POST(req: Request) {
  const e = env();
  if (!e.QSTASH_CURRENT_SIGNING_KEY || !e.QSTASH_NEXT_SIGNING_KEY) return new NextResponse("QStash not configured", { status: 503 });
  const body = await req.text();
  const ok = await new Receiver({ currentSigningKey: e.QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: e.QSTASH_NEXT_SIGNING_KEY })
    .verify({ signature: req.headers.get("upstash-signature") ?? "", body }).catch(() => false);
  if (!ok) return new NextResponse("Unauthorized", { status: 401 });
  const c = admin(), day = todayIST();
  const { data: cfg } = await c.from("settings").select("org_name").single();
  const text = await buildDigest(c, day, cfg?.org_name);
  const { error } = await c.from("daily_digests").upsert({ digest_date: day, body: text });
  if (error) { console.error("[daily-digest]", error); return new NextResponse("DB error", { status: 500 }); }
  await bustDashboards();
  return NextResponse.json({ ok: true, day });
}
