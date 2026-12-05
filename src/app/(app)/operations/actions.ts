"use server";
import { z } from "zod";
import { run, must, fd, num, day } from "@/lib/action";
import { KIT } from "@/lib/auth-roles";
import { HYGIENE } from "@/lib/constants";
import { todayIST } from "@/lib/dates";

export async function saveHygiene(checks: boolean[]) {
  return run(KIT, async ({ s, me }) => {
    if (checks.length !== HYGIENE.length) throw new Error("Invalid checklist");
    must(await s.from("hygiene_records").upsert({ record_date: todayIST(), checks, completed_name: me.name, updated_at: new Date().toISOString() }));
    return { msg: checks.every(Boolean) ? "Checklist complete ✓" : "Saved" };
  });
}

const w = z.object({ date: day.optional(), cost: num(0).optional(), desc: z.string().min(2, "Describe the work").max(200), next: day.optional() });
export async function logWork(equipmentId: string, kind: "service" | "repair", form: FormData) {
  return run(KIT, async ({ s }) => {
    const v = w.parse(fd(form));
    must(await s.rpc("log_equipment_work", { p_equipment: equipmentId, p_kind: kind, p_date: v.date ?? null, p_cost: v.cost ?? 0, p_desc: v.desc, p_next: v.next ?? null }));
    return { msg: kind === "service" ? "Service logged" : "Repair logged" };
  });
}
