import { requireMe, FIN, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { Seg, Table, Pill, View, Section } from "@/components/ui";
import { LinkButton } from "@/components/ActionButton";
import { buildDigest } from "@/lib/digest";
import { fmtDay, fmtTime, fyOf, todayIST } from "@/lib/dates";
import { money, waLink } from "@/lib/format";
import { kindLabel } from "@/lib/constants";

const ACT: Record<string, string> = { INSERT: "Added", UPDATE: "Changed", DELETE: "Removed" };

export default async function Reports({ searchParams }: { searchParams: Promise<{ tab?: string; m?: string; t?: string }> }) {
  const me = await requireMe(FIN, "/reports");
  const sp = await searchParams, today = todayIST(), tab = sp.tab ?? "Reports", month = sp.m ?? today.slice(0, 7), fy = fyOf(today);
  const s = await sb();
  const tabs = ["Reports", "Cash book", "Audit trail", ...(BOSS.includes(me.role) ? ["Daily summary"] : [])];
  let body;
  if (tab === "Cash book") {
    const a = month + "-01", b = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 10);
    const [{ data: d }, { data: e }] = await Promise.all([s.from("donations").select("received_on,receipt_no,kind,amount,donors(name)").neq("kind", "in_kind").is("voided_at", null).gte("received_on", a).lt("received_on", b), s.from("expenses").select("spent_on,category,vendor,amount").is("deleted_at", null).gte("spent_on", a).lt("spent_on", b)]);
    const L = [...(d ?? []).map((x) => ({ on: x.received_on, what: `${(x.donors as unknown as { name: string }).name} · ${x.receipt_no} · ${kindLabel(x.kind)}`, in: Number(x.amount), out: 0 })), ...(e ?? []).map((x) => ({ on: x.spent_on, what: `${x.category} · ${x.vendor}`, in: 0, out: Number(x.amount) }))].sort((p, q) => p.on.localeCompare(q.on));
    let bal = 0;
    body = <><form className="sh"><input type="hidden" name="tab" value="Cash book" /><input type="month" name="m" defaultValue={month} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} /><button className="btn">Show</button></form>
      <Table head={["Date", "Particulars", "In", "Out", "Balance"]} rows={L.map((x) => { bal += x.in - x.out; return [fmtDay(x.on), x.what, x.in ? money(x.in) : "", x.out ? money(x.out) : "", money(bal)]; })} empty="No entries this month" /></>;
  } else if (tab === "Audit trail") {
    let q = s.from("audit_log").select("id,at,actor_name,action,table_name,row_id").order("at", { ascending: false }).limit(300);
    if (sp.t) q = q.eq("table_name", sp.t);
    const { data } = await q;
    body = <><form className="sh"><input type="hidden" name="tab" value="Audit trail" /><input name="t" placeholder="Filter by table e.g. donations" defaultValue={sp.t} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} /><button className="btn">Filter</button></form>
      <Table head={["When", "Who", "Action", "Record"]} rows={(data ?? []).map((a) => [`${fmtDay(a.at.slice(0, 10))} · ${fmtTime(a.at)}`, a.actor_name ?? "—", <Pill key="p" c={a.action === "DELETE" ? "out" : a.action === "UPDATE" ? "low" : "ok"} t={ACT[a.action] ?? a.action} />, <span className="mono" key="r">{a.table_name}</span>])} empty="No activity yet" /></>;
  } else if (tab === "Daily summary") {
    const { data: cfg } = await s.from("settings").select("director_whatsapp,org_name").single();
    const text = await buildDigest(s, today, cfg?.org_name);
    const wa = waLink(cfg?.director_whatsapp, text);
    body = <Section title="Today so far" actions={wa ? <LinkButton primary href={wa} label="Send to director on WhatsApp" /> : <small>Set the director’s WhatsApp number in Settings</small>}><div className="card" style={{ whiteSpace: "pre-wrap", padding: 16 }}>{text}</div>
      <p style={{ color: "var(--dim)", fontSize: 12 }}>A snapshot is also saved automatically every evening by a scheduled job.</p></Section>;
  } else {
    const y = Number(fy.slice(0, 4));
    body = <><Section title="Excel exports"><div className="card" style={{ display: "grid", gap: 14, padding: 18 }}>
      <div><b>Monthly report</b><form action="/api/reports/monthly" style={{ display: "flex", gap: 8, marginTop: 6 }}><input type="month" name="month" defaultValue={month} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} /><button className="btn p">Download .xlsx</button></form></div>
      <div><b>Financial year</b><form action="/api/reports/fy" style={{ display: "flex", gap: 8, marginTop: 6 }}><select name="fy" defaultValue={fy} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }}>{[fy, `${y - 1}-${String(y).slice(2)}`, `${y - 2}-${String(y - 1).slice(2)}`].map((f) => <option key={f}>{f}</option>)}</select><button className="btn p">Download .xlsx</button></form></div>
      <div><b>Tax working (80G, donor-wise)</b><form action="/api/reports/tax" style={{ display: "flex", gap: 8, marginTop: 6 }}><select name="fy" defaultValue={fy} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }}>{[fy, `${y - 1}-${String(y).slice(2)}`, `${y - 2}-${String(y - 1).slice(2)}`].map((f) => <option key={f}>{f}</option>)}</select><button className="btn p">Download .xlsx</button></form></div>
    </div></Section></>;
  }
  return <View><Seg base="/reports" tabs={tabs} current={tab} />{body}</View>;
}
