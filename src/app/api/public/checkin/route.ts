import { z } from "zod";
import { admin } from "@/lib/supabase/admin";
import { guardPublicPost, json } from "@/lib/public-api";
import { PURPOSES } from "@/lib/constants";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{8,17}$/, "Enter a valid phone number"),
  people: z.coerce.number().int().min(1).max(50),
  purpose: z.enum(PURPOSES as [string, ...string[]]),
  host: z.string().trim().max(80).optional(),
});

export async function POST(req: Request) {
  const g = await guardPublicPost(req, "publicCheckin");
  if ("res" in g) return g.res;
  const p = schema.safeParse(g.body);
  if (!p.success) return json({ error: p.error.issues[0].message }, 400);
  const v = p.data;
  const { data, error } = await admin().from("visitors").insert({ name: v.name, phone: v.phone, people: v.people, purpose: v.purpose, host: v.host || "Front desk", source: "qr", checked_in_at: new Date().toISOString() }).select("pass_no").single();
  if (error) { console.error("[public/checkin]", error); return json({ error: "Could not check in. Please ask the front desk." }, 500); }
  return json({ ok: true, pass: (data as { pass_no: number }).pass_no });
}
