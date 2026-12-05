import { z } from "zod";
import { admin } from "@/lib/supabase/admin";
import { bust, slotsKey } from "@/lib/cache";
import { guardPublicPost, json } from "@/lib/public-api";
import { SLOTS, DONATION_TYPES } from "@/lib/constants";
import { addDays, todayIST } from "@/lib/dates";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{8,17}$/, "Enter a valid phone number"),
  donation_type: z.enum(DONATION_TYPES as [string, ...string[]]),
  guests: z.coerce.number().int().min(1).max(50),
  visit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot_hour: z.coerce.number().refine((h) => SLOTS.includes(h), "Invalid slot"),
});

export async function POST(req: Request) {
  const g = await guardPublicPost(req, "publicBook");
  if ("res" in g) return g.res;
  const p = schema.safeParse(g.body);
  if (!p.success) return json({ error: p.error.issues[0].message }, 400);
  const v = p.data;
  if (v.visit_date < todayIST() || v.visit_date > addDays(todayIST(), 90)) return json({ error: "Please pick a date within the next 90 days." }, 400);
  const { error } = await admin().from("donor_bookings").insert({ ...v, source: "public", status: "confirmed" });
  if (error) {
    if (error.code === "23505") return json({ error: "Sorry, that slot was just taken. Please choose another." }, 409);
    if (/slot_in_past/.test(error.message)) return json({ error: "That time has already passed." }, 400);
    console.error("[public/book]", error);
    return json({ error: "Could not book right now. Please try again." }, 500);
  }
  await bust(slotsKey(v.visit_date));
  return json({ ok: true });
}
