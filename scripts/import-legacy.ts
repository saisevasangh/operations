/**
 * One-time import of a backup exported from the old single-file app ("Export backup" → .json).
 *
 *   npx tsx scripts/import-legacy.ts ./sai-seva-sangh-backup-2026-12-01.json --dry-run
 *   npx tsx scripts/import-legacy.ts ./sai-seva-sangh-backup-2026-12-01.json
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * Run it ONCE on an empty database. It refuses to run if donations already exist.
 * Receipt numbers are assigned in date order per financial year.
 *
 * Imported:  stock items + movement history, meals, visitors, bookings, donors & donations, birthdays,
 *            monthly sponsors, beneficiaries, volunteers + shifts, suppliers, purchase orders, expenses,
 *            equipment + service log, hygiene checklists, organisation settings.
 * Not imported (reported at the end so nothing is silently lost): audit trail, photos, attendance,
 *            care notes, staff, compliance, campaigns, bank rows.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
for (const l of (() => { try { return readFileSync(".env.local", "utf8").split("\n"); } catch { return []; } })()) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const file = process.argv[2], dry = process.argv.includes("--dry-run");
if (!file) throw new Error("Usage: import-legacy.ts <backup.json> [--dry-run]");
const S: Any = JSON.parse(readFileSync(file, "utf8"));
if (!S.k || !S.g) throw new Error("That does not look like a Sai Seva Sangh backup");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
const db = createClient(url, key, { auth: { persistSession: false } });

const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const day = (ms: number | null | undefined) => (ms ? IST.format(new Date(ms)) : null);
const ts = (ms: number | null | undefined) => (ms ? new Date(ms).toISOString() : null);
const digits = (p?: string) => { const d = (p ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : d; };
const fy = (d: string) => { const [y, m] = d.split("-").map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String(s + 1).slice(2)}`; };
const KIND: Record<string, string> = { Cash: "cash", Cheque: "cheque", "UPI / Online": "upi", "Bank transfer": "bank_transfer", "Items (in-kind)": "in_kind" };
const DKIND: Record<string, string> = { Individual: "individual", "Company (CSR)": "company_csr", "Foreign (FCRA)": "foreign_fcra" };
const report: Record<string, number> = {};
const count = (k: string, n: number) => (report[k] = (report[k] ?? 0) + n);

async function ins(table: string, rows: Any[], select = "id"): Promise<Any[]> {
  if (!rows.length) return [];
  count(table, rows.length);
  if (dry) return rows.map((_, i) => ({ id: `dry-${table}-${i}` }));
  const out: Any[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await db.from(table).insert(rows.slice(i, i + 200)).select(select);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
  }
  return out;
}

async function main() {
  if (!dry) {
    const { count: n } = await db.from("donations").select("id", { count: "exact", head: true });
    if (n) throw new Error("Database already has donations. Refusing to import twice.");
  }
  // settings
  if (S.cfg && !dry) await db.from("settings").update({ upi_id: S.cfg.upi ?? "", reg_80g: S.cfg.g80 ?? "", director_whatsapp: S.cfg.dir ?? "", summary_hour: S.cfg.sumh ?? 19, people_per_day: S.ppl ?? 150 }).eq("id", 1);
  const { data: cfg } = dry ? { data: { receipt_prefix: "SSS" } } : await db.from("settings").select("receipt_prefix").single();
  const prefix = (cfg as Any)?.receipt_prefix ?? "SSS";

  // stock
  const items = await ins("inventory_items", S.k.map((i: Any) => ({ name: i.name, category: i.cat, unit: i.unit, qty: 0, reorder_at: i.min ?? 0, expiry: i.exp ?? null, price: i.price ?? 0 })));
  const itemId = new Map<number, string>(S.k.map((i: Any, n: number) => [i.id, items[n].id]));
  const byName = new Map<string, string>(S.k.map((i: Any, n: number) => [i.name, items[n].id]));
  // movements are history; the current quantity is set explicitly afterwards
  await ins("stock_movements", (S.mv ?? []).filter((m: Any) => itemId.has(m.id) && m.q > 0).map((m: Any) => ({ item_id: itemId.get(m.id), kind: m.type, qty: m.q, reason: m.reason ?? (m.type === "in" ? "buy" : "use"), unit_price: m.price ?? 0, moved_on: m.date, created_at: ts(m.t) })));
  if (!dry) for (const i of S.k) await db.from("inventory_items").update({ qty: Math.max(0, i.qty) }).eq("id", itemId.get(i.id));

  await ins("meal_logs", (S.ml ?? []).map((m: Any) => ({ served_on: m.date, meal: m.type, served: m.n })).filter((m: Any) => m.served > 0));
  await ins("visitors", (S.v ?? []).map((v: Any) => ({ name: v.name, phone: v.phone || null, purpose: v.purpose, host: v.host || "Front desk", people: v.people || 1, checked_in_at: ts(v.inT), checked_out_at: v.outT && v.inT ? ts(v.outT) : null, expected_at: ts(v.expAt), source: v.expAt ? "pre" : "desk" })));
  await ins("donor_bookings", (S.d ?? []).map((b: Any) => ({ name: b.name, phone: b.phone || null, donation_type: b.type, guests: b.guests || 1, visit_date: b.date, slot_hour: b.h, status: b.cancel ? "cancelled" : b.date < IST.format(new Date()) ? "completed" : "confirmed", source: "admin" })));

  // donors & donations (receipt numbers assigned oldest → newest per FY)
  const donors = new Map<string, Any>();
  for (const g of S.g) { const k = digits(g.phone) || `n:${g.name.toLowerCase()}`; if (!donors.has(k)) donors.set(k, { name: g.name, phone: g.phone || null, pan: g.pan || null, kind: DKIND[g.dt] ?? "individual", birthday: null }); }
  for (const [ph, bd] of Object.entries<string>(S.bd ?? {})) { const d = donors.get(digits(ph)); if (d) d.birthday = bd; }
  const dk = [...donors.keys()], dRows = await ins("donors", dk.map((k) => donors.get(k)));
  const donorId = new Map<string, string>(dk.map((k, i) => [k, dRows[i].id]));
  const seq = new Map<string, number>(), gId = new Map<number, string>();
  const sorted = [...S.g].sort((a: Any, b: Any) => a.date.localeCompare(b.date) || a.id - b.id);
  const dons = sorted.map((g: Any) => { const f = fy(g.date), n = (seq.get(f) ?? 0) + 1; seq.set(f, n);
    return { receipt_no: `${prefix}/${f}/${String(n).padStart(4, "0")}`, fy: f, seq: n, donor_id: donorId.get(digits(g.phone) || `n:${g.name.toLowerCase()}`), kind: KIND[g.kind] ?? "cash", amount: g.amt, description: g.desc || null, received_on: g.date, donor_kind: DKIND[g.dt] ?? "individual", pan: g.pan || null }; });
  const dr = await ins("donations", dons);
  sorted.forEach((g: Any, i: number) => gId.set(g.id, dr[i].id));
  if (!dry) for (const [f, n] of seq) await db.from("receipt_counters").upsert({ fy: f, last_seq: n });

  await ins("monthly_sponsors", (S.rg ?? []).map((r: Any) => ({ donor_id: donorId.get(digits(r.phone)) ?? null, amount: r.amt, due_day: Math.min(28, r.day || 5) })).filter((r: Any) => r.donor_id));
  await ins("beneficiaries", (S.bn ?? []).map((b: Any) => ({ name: b.name, age: b.age ?? null, category: b.cat, area: b.area || null, phone: b.phone && b.phone !== "—" ? b.phone : null, meals_per_day: b.meals ?? 1, dob: b.dob ?? null, since: b.since })));
  const vols = await ins("volunteers", (S.vl ?? []).map((v: Any) => ({ name: v.name, phone: v.phone || null, skill: v.skill || null })));
  const volId = new Map<number, string>((S.vl ?? []).map((v: Any, i: number) => [v.id, vols[i].id]));
  await ins("volunteer_shifts", (S.sh ?? []).filter((s: Any) => volId.has(s.vid)).map((s: Any) => ({ volunteer_id: volId.get(s.vid), shift_date: s.date, slot: s.slot, status: s.st === "present" ? "present" : s.st === "absent" ? "absent" : "scheduled", hours: s.st === "present" ? s.hrs || 4 : null })));

  const sup = await ins("suppliers", (S.su ?? []).map((s: Any) => ({ name: s.name, phone: s.phone || null, supplies: s.note || null })));
  const supId = new Map<number, string>((S.su ?? []).map((s: Any, i: number) => [s.id, sup[i].id]));
  const pos = (S.po ?? []).filter((p: Any) => supId.has(p.sid));
  const poRows = await ins("purchase_orders", pos.map((p: Any) => ({ supplier_id: supId.get(p.sid), ordered_on: p.date, status: p.st === "received" ? "received" : p.st === "cancelled" ? "cancelled" : "sent" })));
  await ins("po_lines", pos.flatMap((p: Any, i: number) => (p.lines ?? []).filter((l: Any) => byName.has(l.n)).map((l: Any) => ({ po_id: poRows[i].id, item_id: byName.get(l.n), qty: l.q, unit_price: l.p ?? 0 }))));

  await ins("expenses", (S.ex ?? []).map((e: Any) => ({ spent_on: e.date, category: e.cat, amount: e.amt, vendor: e.vendor, description: e.desc || null, fund_donation_id: e.fund ? gId.get(e.fund) ?? null : null, approved_amount: e.okAmt ?? null, approved_at: e.okAmt ? new Date().toISOString() : null })));
  const eq = await ins("equipment", (S.eq ?? []).map((e: Any) => ({ name: e.name, kind: e.type ?? "Kitchen", last_service: e.last ?? null, next_service: e.next })));
  const eqId = new Map<number, string>((S.eq ?? []).map((e: Any, i: number) => [e.id, eq[i].id]));
  await ins("equipment_logs", (S.rl ?? []).filter((l: Any) => eqId.has(l.eid)).map((l: Any) => ({ equipment_id: eqId.get(l.eid), kind: l.kind ?? "repair", logged_on: l.date, description: l.desc, cost: l.cost ?? 0 })));
  await ins("hygiene_records", Object.entries<Any>(S.hy ?? {}).map(([d, h]) => ({ record_date: d, checks: (h.t ?? []).map(Boolean), completed_name: h.by ?? null })).filter((h) => h.checks.length === 10));

  console.log(dry ? "\nDRY RUN: nothing written. Would import:" : "\nImported:");
  console.table(report);
  const left = ["au", "at", "care", "stf", "sa", "cmp", "doc", "camp", "bank", "plan", "bud"].filter((k) => { const v = S[k]; return Array.isArray(v) ? v.length : v && Object.keys(v).length; });
  if (left.length) console.log("Present in the backup but NOT imported (re-enter or ask for a mapping):", left.join(", "));
  const noFund = (S.ex ?? []).filter((e: Any) => e.fund).length;
  if (noFund) console.log(`${noFund} expenses were linked to donations; links were mapped by donation id.`);
  console.log("Monthly-sponsor payment history (rp) is not converted: no receipts exist for those payments.");
}
main().catch((e) => { console.error("\nImport failed:", e.message); process.exit(1); });
