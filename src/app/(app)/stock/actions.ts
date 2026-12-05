"use server";
import { z } from "zod";
import { run, must, fd, num, day } from "@/lib/action";
import { KIT } from "@/lib/auth-roles";

const mv = z.object({ qty: num(0.01), reason: z.enum(["use", "waste", "other"]).optional(), note: z.string().max(200).optional(), date: day.optional() });

export async function moveStock(itemId: string, kind: "in" | "out", form: FormData) {
  return run(KIT, async ({ s }) => {
    const v = mv.parse(fd(form));
    must(await s.rpc("apply_stock_movement", { p_item: itemId, p_kind: kind, p_qty: v.qty, p_reason: kind === "in" ? "buy" : (v.reason ?? "use"), p_note: v.note ?? null, p_date: v.date ?? null }));
    return { msg: kind === "in" ? "Stock added" : "Stock updated" };
  });
}
