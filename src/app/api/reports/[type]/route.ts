import { getHidden } from "@/lib/menu-access";
import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { FIN } from "@/lib/auth-roles";
import { sb } from "@/lib/supabase/server";
import { limit } from "@/lib/ratelimit";
import { addDays, fyOf, fyRange, todayIST } from "@/lib/dates";
import { kindLabel } from "@/lib/constants";

export const dynamic = "force-dynamic";
type Col = [header: string, key: string, width?: number, money?: boolean];

function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map(([header, key, width]) => ({ header, key, width: width ?? 18 }));
  ws.addRows(rows);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  cols.forEach(([, key, , m]) => m && (ws.getColumn(key).numFmt = '"₹"#,##0.00'));
  return ws;
}

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const me = await getMe();
  if (!me || !FIN.includes(me.role) || (await getHidden(me.role)).has("/reports")) return new NextResponse("Forbidden", { status: 403 });
  if (!(await limit("export", me.id)).ok) return new NextResponse("Too many exports. Wait a minute.", { status: 429 });
  const { type } = await params;
  const q = new URL(req.url).searchParams, today = todayIST();
  const fy = /^\d{4}-\d{2}$/.test(q.get("fy") ?? "") ? q.get("fy")! : fyOf(today);
  const month = /^\d{4}-\d{2}$/.test(q.get("month") ?? "") ? q.get("month")! : today.slice(0, 7);
  const [from, to] = type === "monthly" ? [`${month}-01`, addDays(`${month}-01`, 31).slice(0, 7) + "-01"] : [fyRange(fy).from, addDays(fyRange(fy).to, 1)];
  const s = await sb();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Sai Seva Sangh";

  const { data: don } = await s.from("donations").select("receipt_no,received_on,kind,amount,pan,donor_kind,description,voided_at,donors(name,phone,address)").gte("received_on", from).lt("received_on", to).order("received_on").order("seq");
  const donRows = (don ?? []).map((d) => { const x = d.donors as unknown as { name: string; phone: string | null; address: string | null }; return { receipt: d.receipt_no, date: d.received_on, donor: x.name, phone: x.phone, pan: d.pan, kind: kindLabel(d.kind), donor_kind: d.donor_kind, amount: Number(d.amount), note: d.description, status: d.voided_at ? "VOID" : "" }; });
  const donCols: Col[] = [["Receipt", "receipt", 22], ["Date", "date", 12], ["Donor", "donor", 26], ["Phone", "phone", 14], ["PAN", "pan", 13], ["Type", "kind", 14], ["Donor type", "donor_kind", 14], ["Amount", "amount", 14, true], ["Purpose", "note", 30], ["Status", "status", 8]];

  if (type === "tax") {
    sheet(wb, `Donations ${fy}`, donCols, donRows.filter((r) => r.status !== "VOID"));
    const by = new Map<string, { donor: string; pan: string | null; total: number; n: number }>();
    donRows.filter((r) => r.status !== "VOID" && r.kind !== "Items (in-kind)").forEach((r) => { const k = r.pan ?? r.donor; const t = by.get(k) ?? { donor: r.donor, pan: r.pan, total: 0, n: 0 }; t.total += r.amount; t.n++; by.set(k, t); });
    sheet(wb, "Donor-wise totals", [["Donor", "donor", 28], ["PAN", "pan", 14], ["Gifts", "n", 8], ["Total", "total", 16, true]], [...by.values()].sort((a, b) => b.total - a.total));
  } else {
    sheet(wb, "Donations", donCols, donRows);
    const { data: ex } = await s.from("expenses").select("spent_on,category,vendor,description,amount,pay_mode").is("deleted_at", null).gte("spent_on", from).lt("spent_on", to).order("spent_on");
    sheet(wb, "Expenses", [["Date", "spent_on", 12], ["Category", "category", 22], ["Paid to", "vendor", 24], ["Details", "description", 34], ["Mode", "pay_mode", 10], ["Amount", "amount", 14, true]], (ex ?? []).map((e) => ({ ...e, amount: Number(e.amount) })));
    const cat = new Map<string, number>(); (ex ?? []).forEach((e) => cat.set(e.category, (cat.get(e.category) ?? 0) + Number(e.amount)));
    const got = donRows.filter((r) => !r.status && r.kind !== "Items (in-kind)").reduce((a, r) => a + r.amount, 0), spent = [...cat.values()].reduce((a, b) => a + b, 0);
    sheet(wb, "Summary", [["Item", "k", 30], ["Amount", "v", 16, true]], [{ k: "Received (cash & online)", v: got }, { k: "Spent", v: spent }, { k: "Balance", v: got - spent }, { k: "", v: null }, ...[...cat].map(([k, v]) => ({ k: `  ${k}`, v }))]);
  }
  const buf = await wb.xlsx.writeBuffer();
  const name = `SaiSevaSangh_${type === "monthly" ? month : fy}_${type}.xlsx`;
  return new NextResponse(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}
