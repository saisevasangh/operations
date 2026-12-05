import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, fmtLong, istStart } from "./dates";
import { money } from "./format";

/** Plain-text end-of-day summary. Works with either the user's client (RLS-limited) or the service client (cron). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function buildDigest(c: SupabaseClient<any, "public", any>, day: string, org = "Sai Seva Sangh"): Promise<string> {
  const a = istStart(day).toISOString(), b = istStart(addDays(day, 1)).toISOString();
  const [meals, vis, don, exp, items, bk] = await Promise.all([
    c.from("meal_logs").select("meal,served").eq("served_on", day),
    c.from("visitors").select("people").gte("checked_in_at", a).lt("checked_in_at", b),
    c.from("donations").select("amount,kind").eq("received_on", day).is("voided_at", null),
    c.from("expenses").select("amount").eq("spent_on", day).is("deleted_at", null),
    c.from("inventory_items").select("name,qty,reorder_at,unit").eq("active", true),
    c.from("donor_bookings").select("name,slot_hour").eq("visit_date", addDays(day, 1)).eq("status", "confirmed").order("slot_hour"),
  ]);
  const sum = (r: { data: { [k: string]: unknown }[] | null }, k: string) => (r.data ?? []).reduce((x, y) => x + Number(y[k] ?? 0), 0);
  const low = (items.data ?? []).filter((i) => Number(i.qty) <= Number(i.reorder_at));
  const cash = (don.data ?? []).filter((d) => d.kind !== "in_kind").reduce((x, d) => x + Number(d.amount), 0);
  return [`🙏 ${org} · ${fmtLong(day)}`, `🍲 Meals served: ${sum(meals, "served")}`, `🪪 Visitors: ${(vis.data ?? []).length} (${sum(vis, "people")} people)`,
    `💝 Received: ${money(cash)}`, `💰 Spent: ${money(sum(exp, "amount"))}`,
    low.length ? `⚠️ Low stock: ${low.map((i) => `${i.name} (${i.qty} ${i.unit})`).join(", ")}` : "✅ Stock healthy",
    (bk.data ?? []).length ? `🗓️ Tomorrow: ${(bk.data ?? []).length} donor visit(s)` : ""].filter(Boolean).join("\n");
}
