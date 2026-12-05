import Link from "next/link";
import { requireMe, FRONT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { FormButton } from "@/components/FormModal";
import { ActionButton } from "@/components/ActionButton";
import { Seg, Table, Pill, View, Section, Kpis } from "@/components/ui";
import { addDays, fmtTime, istStart, todayIST } from "@/lib/dates";
import { PURPOSES, opt } from "@/lib/constants";
import { checkIn, checkOut, arrive } from "./actions";

const fields = [
  { name: "name", label: "Visitor name", required: true, wide: true }, { name: "phone", label: "Phone", type: "tel" as const },
  { name: "people", label: "No. of people", type: "number" as const, min: 1, step: "1", def: 1, required: true },
  { name: "purpose", label: "Purpose", type: "select" as const, options: opt(PURPOSES), required: true },
  { name: "host", label: "Meeting whom", def: "Front desk" },
];

export default async function Visitors({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requireMe(FRONT, "/visitors");
  const { f = "Today" } = await searchParams;
  const s = await sb(), today = todayIST(), start = istStart(today).toISOString();
  const since = istStart(addDays(today, -41)).toISOString();
  const { data } = await s.from("visitors").select("*").or(`checked_in_at.gte.${since},expected_at.gte.${start}`).order("created_at", { ascending: false }).limit(500);
  const all = data ?? [];
  const todays = all.filter((v) => (v.checked_in_at && v.checked_in_at >= start) || (v.expected_at && v.expected_at >= start && !v.checked_in_at));
  const inside = all.filter((v) => v.checked_in_at && !v.checked_out_at);
  const list = f === "Inside" ? inside : f === "Expected" ? all.filter((v) => !v.checked_in_at && v.expected_at) : f === "Today" ? todays : all.filter((v) => v.checked_in_at);
  const { data: counts } = await s.from("visitors").select("phone_digits").not("checked_in_at", "is", null).neq("phone_digits", "");
  const visits = new Map<string, number>(); (counts ?? []).forEach((c) => visits.set(c.phone_digits, (visits.get(c.phone_digits) ?? 0) + 1));
  const weeks = Array.from({ length: 6 }, (_, i) => { const a = addDays(today, -7 * (5 - i) - 6), b = addDays(today, -7 * (5 - i));
    return { l: b.slice(5), n: all.filter((v) => v.checked_in_at && v.checked_in_at >= istStart(a).toISOString() && v.checked_in_at < istStart(addDays(b, 1)).toISOString()).reduce((x, v) => x + v.people, 0) }; });
  const mx = Math.max(1, ...weeks.map((w) => w.n));
  return (
    <View>
      <Kpis items={[["Inside now", String(inside.length)], ["Visitors today", String(todays.filter((v) => v.checked_in_at).length)], ["Expected", String(all.filter((v) => !v.checked_in_at && v.expected_at).length)]]} />
      <div className="card"><b style={{ fontSize: 13 }}>People per week</b><div className="chart" style={{ marginTop: 10 }}>{weeks.map((w) => <div className="b" key={w.l}><i style={{ height: `${(w.n / mx) * 100}%` }} /><em>{w.l}</em></div>)}</div></div>
      <div className="sh"><Seg base="/visitors" param="f" tabs={["Today", "Inside", "Expected", "Recent"]} current={f} />
        <div className="act"><Link className="btn s" href="/visitors/gate-qr">Gate QR</Link>
          <FormButton label="Pre-register" title="Pre-register a visitor" fields={[...fields, { name: "expected_at", label: "Expected (date & time)", type: "text" as const, placeholder: "YYYY-MM-DDTHH:MM", required: true }]} action={checkIn.bind(null, "pre")} submitLabel="Save" />
          <FormButton primary label="+ Check in" title="Check in visitor" fields={[...fields, { name: "photo", label: "Photo (optional)", type: "file" as const, capture: "user" as const, wide: true }]} action={checkIn.bind(null, "now")} submitLabel="Check in" /></div></div>
      <Table head={["Pass", "Visitor", "Purpose", "In / Out", "Status", ""]} rows={list.map((v) => {
        const st = v.checked_out_at ? ["Left", ""] : v.checked_in_at ? ["Inside", "ok"] : ["Expected", "low"];
        return [<span className="mono" key="p">#{v.pass_no}</span>, <span className="n" key="n">{v.name}{v.phone_digits && (visits.get(v.phone_digits) ?? 0) > 1 && <small>Visit #{visits.get(v.phone_digits)}</small>}<small>{v.people} {v.people > 1 ? "people" : "person"} · {v.source === "qr" ? "self check-in" : v.source}</small></span>,
          <>{v.purpose}<small>to meet {v.host}</small></>, `${fmtTime(v.checked_in_at)} → ${fmtTime(v.checked_out_at)}`, <Pill key="s" t={st[0]} c={st[1] as "ok" | "low" | ""} />,
          <div className="act" key="a">{v.checked_in_at && !v.checked_out_at && <ActionButton label="Check out" primary action={checkOut.bind(null, v.id)} />}
            {!v.checked_in_at && <ActionButton label="Arrived" primary action={arrive.bind(null, v.id)} />}
            {v.checked_in_at && <Link className="btn s" href={`/visitors/${v.id}/pass`} target="_blank">Pass</Link>}</div>];
      })} empty="No visitors in this view" />
    </View>
  );
}
