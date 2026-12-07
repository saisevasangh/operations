"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { run, must, fd, num, day } from "@/lib/action";
import { BOSS, GIVE } from "@/lib/auth-roles";
import { PAN_RE } from "@/lib/format";

const d = z.object({
  name: z.string().min(1, "Enter the donor's name").max(100), phone: z.string().max(20).optional(),
  kind: z.enum(["cash", "cheque", "upi", "bank_transfer", "in_kind"]), amount: num(0.01).max(1e8),
  received_on: day.optional(), pan: z.string().toUpperCase().regex(PAN_RE, "PAN looks wrong (format ABCDE1234F)").optional(),
  donor_kind: z.enum(["individual", "company_csr", "foreign_fcra"]).default("individual"), description: z.string().max(300).optional(),
});

export async function recordDonation(extra: { sponsorId?: string; month?: string; donorId?: string } | null, form: FormData) {
  const r = await run<{ id: string }>(GIVE, async ({ s }) => {
    const v = d.parse(fd(form));
    const rows = must(await s.rpc("record_donation", { p_name: v.name, p_phone: v.phone ?? null, p_kind: v.kind, p_amount: v.amount, p_desc: v.description ?? null,
      p_date: v.received_on ?? null, p_pan: v.pan ?? null, p_donor_kind: v.donor_kind, p_sponsor: extra?.sponsorId ?? null, p_sponsor_month: extra?.month ?? null, p_donor: extra?.donorId ?? null })) as { id: string; receipt_no: string }[];
    return { msg: `Receipt ${rows[0].receipt_no} issued`, data: { id: rows[0].id } };
  });
  if (r.ok && r.data) redirect(`/receipts/${r.data.id}`);   // outside run(): redirect() works by throwing
  return r;
}

export async function voidDonation(id: string, form: FormData) {
  return run(BOSS, async ({ s }) => { must(await s.rpc("void_donation", { p_id: id, p_reason: String(form.get("reason") ?? "") })); return { msg: "Receipt voided" }; });
}

const sp = z.object({ name: z.string().min(1, "Enter a name").max(100), phone: z.string().max(20).optional(), amount: num(1), due_day: z.coerce.number().int().min(1).max(28) });
export async function saveSponsor(id: string | null, form: FormData) {
  return run(GIVE, async ({ s }) => {
    const v = sp.parse(fd(form));
    if (id) { must(await s.from("monthly_sponsors").update({ amount: v.amount, due_day: v.due_day }).eq("id", id)); return { msg: "Saved" }; }
    let donor: string | undefined;
    const digits = (v.phone ?? "").replace(/\D/g, "").slice(-10);
    if (digits.length >= 10) donor = ((must(await s.from("donors").select("id").eq("phone_digits", digits).maybeSingle()) as { id: string } | null))?.id;
    if (!donor) donor = (must(await s.from("donors").insert({ name: v.name, phone: v.phone ?? null }).select("id").single()) as unknown as { id: string }).id;
    must(await s.from("monthly_sponsors").insert({ donor_id: donor, amount: v.amount, due_day: v.due_day }));
    return { msg: "Sponsor added" };
  });
}
export async function stopSponsor(id: string) {
  return run(GIVE, async ({ s }) => { must(await s.from("monthly_sponsors").update({ active: false }).eq("id", id)); return { msg: "Sponsorship stopped" }; });
}
