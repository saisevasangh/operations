import { requireMe, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { CheckList } from "@/components/CheckList";
import { Kpis, Seg, View, Section, Pill } from "@/components/ui";
import { fmtLong, todayIST } from "@/lib/dates";
import { money } from "@/lib/format";
import { setStaffAttendance } from "./actions";

export default async function Staff({ searchParams }: { searchParams: Promise<{ tab?: string; d?: string; m?: string }> }) {
  const me = await requireMe(BOSS, "/staff");
  const sp = await searchParams, tab = sp.tab ?? "Staff", today = todayIST();
  const s = await sb();
  const { data: staff } = await s.from("staff").select("id,name,role,salary").eq("active", true).order("name");
  const list = staff ?? [];
  let body;
  if (tab === "Attendance") {
    const date = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) && sp.d <= today ? sp.d : today;
    const { data: att } = await s.from("staff_attendance").select("staff_id").eq("att_date", date);
    body = <>
      <form className="sh" style={{ gap: 8 }}><input type="hidden" name="tab" value="Attendance" />
        <input type="date" name="d" defaultValue={date} max={today} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} /><button className="btn">Show</button>
        <span style={{ color: "var(--dim)", fontSize: 13 }}>{fmtLong(date)}</span></form>
      <CheckList key={date} people={list.map((x) => ({ id: x.id, name: x.name, sub: x.role ?? undefined }))} present={(att ?? []).map((a) => a.staff_id)} toggle={setStaffAttendance.bind(null, date)} empty="Add staff first (Staff tab)" />
    </>;
  } else if (tab === "Monthly sheet") {
    const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
    const first = `${month}-01`, nDays = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
    const last = `${month}-${String(nDays).padStart(2, "0")}`, upto = last < today ? last : today;
    const elapsed = upto < first ? 0 : Number(upto.slice(8));
    const { data: att } = await s.from("staff_attendance").select("staff_id,att_date").gte("att_date", first).lte("att_date", last);
    const by = new Map<string, Set<string>>(); (att ?? []).forEach((a) => { const t = by.get(a.staff_id) ?? new Set<string>(); t.add(a.att_date); by.set(a.staff_id, t); });
    const dayNums = Array.from({ length: nDays }, (_, i) => i + 1);
    const cell: React.CSSProperties = { width: 22, minWidth: 22, textAlign: "center", padding: "6px 0", fontSize: 11 };
    body = <>
      <form className="sh"><input type="hidden" name="tab" value="Monthly sheet" /><input type="month" name="m" defaultValue={month} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} /><button className="btn">Show</button></form>
      <div className="card" style={{ overflowX: "auto", padding: 0 }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th style={{ textAlign: "left", padding: "10px 12px", position: "sticky", left: 0, background: "var(--card, #fff)" }}>Staff</th>{dayNums.map((n) => <th key={n} style={{ ...cell, color: "var(--dim)", fontWeight: 600 }}>{n}</th>)}<th style={{ padding: "10px 12px" }}>Present</th></tr></thead>
          <tbody>{list.map((x) => { const p = by.get(x.id) ?? new Set<string>(); const n = [...p].length;
            return <tr key={x.id} style={{ borderTop: "1px solid var(--line)" }}>
              <td style={{ padding: "8px 12px", whiteSpace: "nowrap", position: "sticky", left: 0, background: "var(--card, #fff)" }}><b>{x.name}</b></td>
              {dayNums.map((d) => { const ds = `${month}-${String(d).padStart(2, "0")}`; const on = p.has(ds), future = ds > today;
                return <td key={d} style={{ ...cell, color: on ? "var(--good)" : "var(--dim)", opacity: future ? .3 : 1 }} title={ds}>{on ? "●" : future ? "" : "·"}</td>; })}
              <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}><Pill c={elapsed && n / elapsed < 0.75 ? "low" : "ok"} t={`${n} / ${elapsed}`} /></td></tr>; })}
            {!list.length && <tr><td className="empty" colSpan={nDays + 2}>No staff yet</td></tr>}</tbody>
        </table>
      </div>
      <p style={{ color: "var(--dim)", fontSize: 12 }}>● present · · absent. Amber when attendance is below 75% of days so far.</p>
    </>;
  } else {
    body = <ResourcePage rkey="staff" role={me.role} />;
  }
  const todayAtt = tab === "Staff" ? (await s.from("staff_attendance").select("staff_id", { count: "exact", head: true }).eq("att_date", today)).count ?? 0 : null;
  return <View>
    <Kpis items={[["Staff", String(list.length)], ["Monthly payroll", money(list.reduce((a, x) => a + Number(x.salary), 0))], ...(todayAtt != null ? [["Present today", `${todayAtt} / ${list.length}`] as [string, string]] : [])]} />
    <Seg base="/staff" tabs={["Staff", "Attendance", "Monthly sheet"]} current={tab} />{body}
  </View>;
}
