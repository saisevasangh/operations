import "server-only";
import { sb } from "./supabase/server";
import { fmtDay } from "./dates";
import { money } from "./format";
import type { Opt } from "@/components/FormModal";
import type { OptionSource } from "./resources";

export async function loadOptions(kind: OptionSource): Promise<Opt[]> {
  const s = await sb();
  switch (kind) {
    case "beneficiaries": {
      const { data } = await s.from("beneficiaries").select("id,name").eq("active", true).order("name");
      return (data ?? []).map((r) => ({ value: r.id, label: r.name }));
    }
    case "suppliers": {
      const { data } = await s.from("suppliers").select("id,name").eq("active", true).order("name");
      return (data ?? []).map((r) => ({ value: r.id, label: r.name }));
    }
    case "items": {
      const { data } = await s.from("inventory_items").select("id,name,unit").eq("active", true).order("name");
      return (data ?? []).map((r) => ({ value: r.id, label: `${r.name} (${r.unit})` }));
    }
    case "funds": {
      // Cash donations that still have money left to spend.
      const [{ data: d }, { data: e }] = await Promise.all([
        s.from("donations").select("id,receipt_no,amount,received_on,donors(name)").neq("kind", "in_kind").is("voided_at", null).order("received_on", { ascending: false }).limit(200),
        s.from("expenses").select("fund_donation_id,amount").not("fund_donation_id", "is", null).is("deleted_at", null),
      ]);
      const used = new Map<string, number>();
      (e ?? []).forEach((x) => used.set(x.fund_donation_id!, (used.get(x.fund_donation_id!) ?? 0) + Number(x.amount)));
      const out: Opt[] = [{ value: "", label: "General funds" }];
      (d ?? []).forEach((x) => {
        const left = Number(x.amount) - (used.get(x.id) ?? 0);
        const donor = (x.donors as unknown as { name: string } | null)?.name ?? "";
        if (left > 0) out.push({ value: x.id, label: `${donor} · ${fmtDay(x.received_on)} · ${money(left)} left` });
      });
      return out;
    }
  }
}

/** Fill dynamic select options on a resource's fields. */
export async function withOptions<T extends { fields: import("@/components/FormModal").FieldDef[]; optionFrom?: Record<string, OptionSource> }>(r: T): Promise<T["fields"]> {
  if (!r.optionFrom) return r.fields;
  const entries = await Promise.all(Object.entries(r.optionFrom).map(async ([k, v]) => [k, await loadOptions(v)] as const));
  const m = Object.fromEntries(entries);
  return r.fields.map((f) => (m[f.name] ? { ...f, options: m[f.name] } : f));
}
