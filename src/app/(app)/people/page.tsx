import Link from "next/link";
import { requireMe, PEOPLE } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { FormButton } from "@/components/FormModal";
import { ActionButton } from "@/components/ActionButton";
import { Seg, Table, Pill, View, Section } from "@/components/ui";
import { fmtDay, todayIST } from "@/lib/dates";
import { MEALS, SHIFT_SLOTS, opt } from "@/lib/constants";
import { scheduleShift, markShift } from "./actions";
import { AttendanceList } from "./AttendanceList";

export default async function People({ searchParams }: { searchParams: Promise<{ tab?: string; d?: string; m?: string }> }) {
  const me = await requireMe(PEOPLE, "/people");
  const sp = await searchParams, tab = sp.tab ?? "Beneficiaries", today = todayIST();
  const s = await sb();
  let body;
  if (tab === "Volunteers") body = <ResourcePage rkey="volunteers" role={me.role} />;
  else if (tab === "Shifts") {
    const [{ data }, vols] = await Promise.all([s.from("volunteer_shifts").select("id,shift_date,slot,status,hours,volunteers(name)").order("shift_date", { ascending: false }).limit(100), s.from("volunteers").select("id,name").eq("active", true).order("name")]);
    const rows = data ?? [];
    const { data: all } = await s.from("volunteer_shifts").select("volunteer_id,hours,volunteers(name)").eq("status", "present");
    const hrs = new Map<string, { n: string; h: number }>(); (all ?? []).forEach((x) => { const t = hrs.get(x.volunteer_id) ?? { n: (x.volunteers as unknown as { name: string }).name, h: 0 }; t.h += Number(x.hours ?? 0); hrs.set(x.volunteer_id, t); });
    body = <>
      <Section title="Volunteer shifts" actions={<FormButton primary label="+ Schedule shift" title="Schedule a shift" fields={[{ name: "volunteer_id", label: "Volunteer", type: "select", required: true, wide: true, options: (vols.data ?? []).map((v) => ({ value: v.id, label: v.name })) }, { name: "shift_date", label: "Date", type: "date", def: today, required: true }, { name: "slot", label: "Slot", type: "select", options: opt(SHIFT_SLOTS), required: true }]} action={scheduleShift} submitLabel="Schedule" />}>
        <Table head={["Date", "Volunteer", "Slot", "Status", ""]} rows={rows.map((r) => [fmtDay(r.shift_date), <span className="n" key="n">{(r.volunteers as unknown as { name: string }).name}</span>, r.slot, <Pill key="s" c={r.status === "present" ? "ok" : r.status === "absent" ? "out" : "low"} t={r.status === "present" ? `Present · ${r.hours} h` : r.status === "absent" ? "Absent" : "Scheduled"} />,
          r.status === "scheduled" ? <div className="act" key="a"><FormButton small primary label="Present" title="Hours worked" fields={[{ name: "hours", label: "Hours", type: "number", min: 0.5, max: 24, def: 4, required: true }]} action={markShift.bind(null, r.id, "present")} /><ActionButton label="Absent" action={markShift.bind(null, r.id, "absent", undefined)} /></div> : ""])} empty="No shifts yet" />
      </Section>
      <Section title="Hours served"><Table head={["Volunteer", "Hours", "Certificate"]} rows={[...hrs].map(([id, v]) => [v.n, `${v.h} h`, v.h >= 10 ? <Link key="c" className="btn s" href={`/people/certificate/${id}`} target="_blank">Certificate</Link> : <small key="c">at 10 h</small>])} empty="No completed shifts yet" /></Section>
    </>;
  } else if (tab === "Attendance") {
    const date = sp.d ?? today, meal = sp.m ?? "Lunch";
    const [{ data: ppl }, { data: att }] = await Promise.all([s.from("beneficiaries").select("id,name,category").eq("active", true).order("name"), s.from("meal_attendance").select("beneficiary_id").eq("att_date", date).eq("meal", meal)]);
    body = <><form className="sh" style={{ gap: 8 }}><input type="hidden" name="tab" value="Attendance" />
      <input type="date" name="d" defaultValue={date} max={today} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }} />
      <select name="m" defaultValue={meal} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 9 }}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select><button className="btn">Show</button></form>
      <AttendanceList key={date + meal} people={ppl ?? []} present={(att ?? []).map((a) => a.beneficiary_id)} date={date} meal={meal} /></>;
  } else body = <ResourcePage rkey="beneficiaries" role={me.role} />;
  return <View><Seg base="/people" tabs={["Beneficiaries", "Volunteers", "Shifts", "Attendance"]} current={tab} />{body}</View>;
}
