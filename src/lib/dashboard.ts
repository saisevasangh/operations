import "server-only";
import { sb } from "./supabase/server";
import { cached } from "./cache";
import type { Role } from "./auth-roles";
import { BOSS, DON, FIN, FRONT, GIVE, KIT, PEOPLE } from "./auth-roles";
import { addDays, daysBetween, fmtHour, nextAnniversary, todayIST, fmtTime } from "./dates";
import { money } from "./format";

export type Dash = {
  kpis: [string, string, string][];
  attention: { t: string; sub?: string; href: string; tone: "out" | "low" }[];
  agenda: { t: string; sub: string }[];
  celebrations: { days: number; who: string; what: string; phone: string | null }[];
  activity: { at: string; who: string; msg: string }[];
};

const LABEL: Record<string, string> = {
  inventory_items: "stock item", donations: "donation", donors: "donor", expenses: "expense", visitors: "visitor",
  donor_bookings: "booking", purchase_orders: "purchase order", suppliers: "supplier", beneficiaries: "beneficiary",
  volunteers: "volunteer", equipment: "equipment", care_notes: "care note", settings: "settings", profiles: "user",
  meal_logs: "meal entry", hygiene_records: "hygiene record", campaigns: "campaign", staff: "staff member",
  compliance_deadlines: "deadline", documents: "document", goods_receipts: "goods receipt", monthly_sponsors: "sponsor",
};
const VERB: Record<string, string> = { INSERT: "added", UPDATE: "updated", DELETE: "removed" };

async function compute(role: Role): Promise<Dash> {
  const s = await sb();
  const today = todayIST(), month = today.slice(0, 7), mStart = month + "-01";
  const can = (r: Role[]) => r.includes(role);
  const d: Dash = { kpis: [], attention: [], agenda: [], celebrations: [], activity: [] };
  const jobs: Promise<unknown>[] = [];

  if (can(KIT)) jobs.push((async () => {
    const [{ data: items }, { data: meals }] = await Promise.all([
      s.from("inventory_items").select("name,unit,qty,reorder_at,expiry").eq("active", true),
      s.from("meal_logs").select("served").eq("served_on", today),
    ]);
    const low = (items ?? []).filter((i) => Number(i.qty) <= Number(i.reorder_at));
    d.kpis.push(["Meals served today", String((meals ?? []).reduce((a, m) => a + m.served, 0)), "all meals"]);
    d.kpis.push(["Low or out of stock", String(low.length), `${(items ?? []).length} items tracked`]);
    low.forEach((i) => d.attention.push({ t: `${i.name}: ${Number(i.qty) <= 0 ? "out of stock" : `${i.qty} ${i.unit} left`}`, sub: `Reorder at ${i.reorder_at} ${i.unit}`, href: "/stock", tone: Number(i.qty) <= 0 ? "out" : "low" }));
    (items ?? []).filter((i) => i.expiry && daysBetween(today, i.expiry) <= 7).forEach((i) =>
      d.attention.push({ t: `${i.name} ${daysBetween(today, i.expiry!) < 0 ? "has expired" : `expires in ${daysBetween(today, i.expiry!)} d`}`, href: "/stock", tone: "out" }));
    const { data: eq } = await s.from("equipment").select("name,next_service").eq("active", true).lte("next_service", addDays(today, 14));
    (eq ?? []).forEach((e) => d.attention.push({ t: `${e.name}: service ${e.next_service < today ? "overdue" : "due " + e.next_service}`, href: "/operations", tone: e.next_service < today ? "out" : "low" }));
  })());

  if (can(FRONT) || can(DON) || can(PEOPLE)) jobs.push((async () => {   // visitors · donor bookings · people (each only for its own roles)
    const none = { data: null };
    const start = new Date(`${today}T00:00:00+05:30`).toISOString();
    const [{ data: vis }, { data: bk }, { data: sh }, { data: ben }] = await Promise.all([
      !can(FRONT) ? none : s.from("visitors").select("name,purpose,host,people,checked_in_at,checked_out_at,expected_at").or(`checked_in_at.gte.${start},expected_at.gte.${start}`),
      !can(DON) ? none : s.from("donor_bookings").select("name,donation_type,guests,slot_hour").eq("visit_date", today).eq("status", "confirmed").order("slot_hour"),
      !can(PEOPLE) ? none : s.from("volunteer_shifts").select("slot,status,volunteers(name)").eq("shift_date", today),
      !can(PEOPLE) ? none : s.from("beneficiaries").select("name,phone,dob,since").eq("active", true),
    ]);
    const inside = (vis ?? []).filter((v) => v.checked_in_at && !v.checked_out_at);
    if (can(FRONT)) d.kpis.push(["Visitors inside", String(inside.length), `${(vis ?? []).filter((v) => v.checked_in_at).reduce((a, v) => a + v.people, 0)} people today`]);
    if (can(DON)) d.kpis.push(["Donor visits today", String((bk ?? []).length), "confirmed bookings"]);
    (bk ?? []).forEach((b) => d.agenda.push({ t: `${fmtHour(b.slot_hour)} · ${b.name}`, sub: `${b.donation_type} · ${b.guests} guest${b.guests > 1 ? "s" : ""}` }));
    (vis ?? []).filter((v) => !v.checked_in_at && v.expected_at).forEach((v) => d.agenda.push({ t: `${fmtTime(v.expected_at)} · ${v.name} (expected)`, sub: `${v.purpose} · to meet ${v.host}` }));
    (sh ?? []).forEach((x) => d.agenda.push({ t: `${(x.volunteers as unknown as { name: string } | null)?.name ?? "Volunteer"} · ${x.slot}`, sub: x.status === "present" ? "Present" : "Shift scheduled" }));
    (ben ?? []).forEach((b) => {
      if (b.dob) { const a = nextAnniversary(b.dob, today); if (a.days <= 14) d.celebrations.push({ days: a.days, who: b.name, what: `Birthday${a.years > 0 ? ` · turns ${a.years}` : ""}`, phone: b.phone }); }
      const a = nextAnniversary(b.since, today); if (a.years >= 1 && a.days <= 14) d.celebrations.push({ days: a.days, who: b.name, what: `${a.years} year${a.years > 1 ? "s" : ""} with us`, phone: b.phone });
    });
  })());

  if (can(GIVE)) jobs.push((async () => {   // donations & donors (finance-only parts below are gated)
    const [{ data: g }, { data: e }, { data: don }, { data: sp }, { data: pay }, { data: dl }] = await Promise.all([
      s.from("donations").select("amount,kind,received_on").is("voided_at", null).gte("received_on", mStart),
      s.from("expenses").select("amount").is("deleted_at", null).gte("spent_on", mStart),
      s.from("donations").select("donor_id,received_on,donors(name,phone,birthday)").is("voided_at", null).order("received_on").limit(3000),
      s.from("monthly_sponsors").select("id,amount,due_day,donors(name)").eq("active", true),
      s.from("donations").select("sponsor_id").eq("sponsor_month", month).is("voided_at", null),
      s.from("compliance_deadlines").select("name,due_on").eq("status", "Pending").not("due_on", "is", null).lte("due_on", addDays(today, 30)),
    ]);
    const cash = (g ?? []).filter((x) => x.kind !== "in_kind").reduce((a, x) => a + Number(x.amount), 0);
    const spent = (e ?? []).reduce((a, x) => a + Number(x.amount), 0);
    d.kpis.push(["Received this month", money(cash), "cash & online"]);
    if (can(FIN)) d.kpis.push(["Spent this month", money(spent), `balance ${money(cash - spent)}`]);
    const paid = new Set((pay ?? []).map((p) => p.sponsor_id));
    const dn = Number(today.slice(8));
    (sp ?? []).filter((x) => !paid.has(x.id) && dn >= x.due_day - 3).forEach((x) =>
      d.attention.push({ t: `Sponsor payment due: ${(x.donors as unknown as { name: string } | null)?.name} ${money(x.amount)}`, sub: `Due day ${x.due_day}`, href: "/donations?tab=Monthly%20sponsors", tone: dn > x.due_day + 7 ? "out" : "low" }));
    (dl ?? []).forEach((x) => d.attention.push({ t: `${x.name}: due ${x.due_on}`, href: "/compliance", tone: x.due_on! < today ? "out" : "low" }));
    const first = new Map<string, { name: string; phone: string | null; on: string }>();
    (don ?? []).forEach((x) => { const dd = x.donors as unknown as { name: string; phone: string | null; birthday: string | null }; if (!first.has(x.donor_id)) first.set(x.donor_id, { name: dd.name, phone: dd.phone, on: x.received_on });
      if (dd.birthday) { const a = nextAnniversary(dd.birthday, today); if (a.days <= 14 && !d.celebrations.some((c) => c.who === dd.name && c.what.startsWith("Birthday"))) d.celebrations.push({ days: a.days, who: dd.name, what: "Donor birthday", phone: dd.phone }); } });
    first.forEach((f) => { const a = nextAnniversary(f.on, today); if (a.years >= 1 && a.days <= 14) d.celebrations.push({ days: a.days, who: f.name, what: `Donor for ${a.years} yr${a.years > 1 ? "s" : ""}`, phone: f.phone }); });
    const { data: au } = await s.from("audit_log").select("at,actor_name,action,table_name").not("table_name", "in", "(profiles,settings)").order("at", { ascending: false }).limit(8);
    d.activity = (au ?? []).map((a) => ({ at: a.at, who: a.actor_name ?? "", msg: `${VERB[a.action] ?? a.action} ${LABEL[a.table_name] ?? a.table_name}` }));
  })());

  if (can(BOSS)) jobs.push((async () => {
    const { data } = await s.from("care_notes").select("detail,med_time,beneficiaries(name)").eq("kind", "Medicine").not("med_time", "is", null);
    (data ?? []).forEach((c) => d.attention.push({ t: `💊 ${String(c.med_time).slice(0, 5)} · ${(c.beneficiaries as unknown as { name: string } | null)?.name}`, sub: c.detail, href: "/care", tone: "low" }));
  })());

  await Promise.all(jobs);
  d.celebrations.sort((a, b) => a.days - b.days);
  return d;
}

/** Aggregates are identical for everyone with the same role (RLS is role-based), so cache per role for 60s. */
export const getDashboard = (role: Role) => cached<Dash>(`dash:v3:${role}`, 60, () => compute(role));
