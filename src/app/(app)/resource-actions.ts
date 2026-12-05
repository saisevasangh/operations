"use server";
import { z } from "zod";
import { run, must, fd, type Result } from "@/lib/action";
import { RESOURCES, type Resource } from "@/lib/resources";
import type { FieldDef } from "@/components/FormModal";

function schemaFor(fields: FieldDef[], creating: boolean) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    if (f.createOnly && !creating) continue;
    let t: z.ZodTypeAny;
    if (f.type === "number") {
      let n = z.coerce.number({ message: `${f.label}: enter a number` });
      if (f.min != null) n = n.min(f.min, `${f.label} must be ${f.min} or more`);
      if (f.max != null) n = n.max(f.max, `${f.label} must be ${f.max} or less`);
      t = n;
    } else if (f.type === "date") t = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${f.label}: pick a valid date`);
    else if (f.type === "checkbox") t = z.preprocess((v) => v === "true" || v === "on", z.boolean());
    else t = z.string().max(f.maxLength ?? 500, `${f.label} is too long`);
    shape[f.name] = f.required ? t : t.nullish();
    if (f.required && f.type !== "checkbox") shape[f.name] = z.preprocess((v) => (v == null ? undefined : v), t);
  }
  return z.object(shape);
}

function payload(r: Resource, values: Record<string, unknown>, creating: boolean) {
  const out: Record<string, unknown> = {};
  for (const f of r.fields) {
    if (f.virtual || (f.createOnly && !creating)) continue;
    const v = values[f.name];
    if (v === undefined || v === null || v === "") { if (!creating) out[f.name] = null; continue; }
    out[f.name] = v;
  }
  return out;
}

export async function saveResource(key: string, id: string | null, form: FormData): Promise<Result> {
  const r = RESOURCES[key];
  if (!r) return { ok: false, error: "Unknown record type." };
  return run(r.write, async ({ s }) => {
    const creating = !id;
    const values = schemaFor(r.fields, creating).parse(fd(form));
    const row = payload(r, values, creating);
    if (creating) {
      const ins = must(await s.from(r.table).insert(row).select("id").single()) as unknown as { id: string };
      // Opening stock is a real, audited stock movement, never a direct write to qty.
      if (key === "items" && Number(values.opening) > 0)
        must(await s.rpc("apply_stock_movement", { p_item: ins.id, p_kind: "in", p_qty: Number(values.opening), p_reason: "adjust", p_note: "Opening stock" }));
    } else {
      must(await s.from(r.table).update(row).eq("id", id));
    }
    return { msg: creating ? `${r.singular[0].toUpperCase() + r.singular.slice(1)} added` : "Saved" };
  });
}

export async function deleteResource(key: string, id: string, reason?: string): Promise<Result> {
  const r = RESOURCES[key];
  if (!r || !r.deleteMode) return { ok: false, error: "This record cannot be removed." };
  return run(r.write, async ({ s }) => {
    if (r.deleteMode === "direct") must(await s.from(r.table).delete().eq("id", id));
    else if (r.deleteMode === "archive") must(await s.from(r.table).update({ active: false }).eq("id", id));
    else must(await s.rpc("delete_expense", { p_id: id, p_reason: reason ?? null }));
    return { msg: r.deleteMode === "archive" ? "Archived" : "Removed (the audit trail keeps a record)" };
  });
}
