"use server";
import { z } from "zod";
import { run, must, fd, day } from "@/lib/action";
import { BUY } from "@/lib/auth-roles";
import { uploadImage } from "@/lib/storage";

export async function createPo(form: FormData) {
  return run(BUY, async ({ s }) => {
    const supplier = z.string().uuid("Choose a supplier").parse(form.get("supplier_id"));
    const lines: { item_id: string; qty: number }[] = [];
    for (let i = 0; i < 8; i++) { const it = form.get("i" + i) as string, q = Number(form.get("q" + i)); if (it && q > 0) lines.push({ item_id: it, qty: q }); }
    if (!lines.length) throw new Error("lines_required: add at least one item");
    must(await s.rpc("create_po", { p_supplier: supplier, p_lines: lines }));
    return { msg: "Purchase order created" };
  });
}

export async function receivePo(poId: string, form: FormData) {
  return run(BUY, async ({ s }) => {
    const v = fd(form);
    const lines = [...form.keys()].filter((k) => k.startsWith("q_")).map((k) => ({ po_line_id: k.slice(2), qty: Number(form.get(k)) || 0 })).filter((l) => l.qty > 0);
    const bill = Number(v.bill_amount ?? 0);
    if (bill < 0) throw new Error("amount_invalid");
    const photo = await uploadImage("bills", form.get("photo"));
    must(await s.rpc("receive_po", { p_po: poId, p_received_on: v.received_on ? day.parse(v.received_on) : null, p_lines: lines, p_bill: bill, p_bill_no: v.bill_no ?? null,
      p_fund: v.fund_donation_id ?? null, p_close: v.close === "true", p_photo: photo }));
    return { msg: "Goods received. Stock and expense updated" };
  });
}

export async function cancelPo(id: string) {
  return run(BUY, async ({ s }) => { must(await s.from("purchase_orders").update({ status: "cancelled" }).eq("id", id).eq("status", "sent")); return { msg: "Order cancelled" }; });
}
