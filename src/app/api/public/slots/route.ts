import { z } from "zod";
import { admin } from "@/lib/supabase/admin";
import { cached, slotsKey } from "@/lib/cache";
import { clientIp, limit } from "@/lib/ratelimit";
import { addDays, todayIST } from "@/lib/dates";
import { json } from "@/lib/public-api";

export async function GET(req: Request) {
  const rl = await limit("publicSlots", clientIp(req.headers));
  if (!rl.ok) return json({ error: "Slow down." }, 429, { "Retry-After": String(rl.retryAfter) });
  const date = new URL(req.url).searchParams.get("date") ?? "";
  if (!z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(date).success) return json({ error: "Invalid date" }, 400);
  if (date < todayIST() || date > addDays(todayIST(), 90)) return json({ taken: [], closed: true });
  // Cached 15s in Redis; busted instantly on every booking. Only slot numbers are exposed, never who booked.
  const taken = await cached<number[]>(slotsKey(date), 15, async () => {
    const { data } = await admin().from("donor_bookings").select("slot_hour").eq("visit_date", date).eq("status", "confirmed");
    return (data ?? []).map((r) => r.slot_hour as number);
  });
  return json({ taken });
}
