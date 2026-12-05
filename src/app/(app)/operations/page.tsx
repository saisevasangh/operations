import { requireMe, KIT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { FormButton } from "@/components/FormModal";
import { ResourcePage } from "@/components/ResourcePage";
import { Seg, Table, Pill, View, Section } from "@/components/ui";
import { RESOURCES } from "@/lib/resources";
import { saveResource, deleteResource } from "../resource-actions";
import { ActionButton } from "@/components/ActionButton";
import { addDays, daysBetween, fmtDay, todayIST } from "@/lib/dates";
import { money } from "@/lib/format";
import { HYGIENE } from "@/lib/constants";
import { HygieneChecklist } from "./HygieneChecklist";
import { logWork } from "./actions";

export default async function Operations({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireMe(KIT, "/operations");
  const { tab = "Hygiene" } = await searchParams;
  const s = await sb(), today = todayIST();
  let body;
  if (tab === "Equipment") {
    const [{ data: eq }, { data: logs }] = await Promise.all([s.from("equipment").select("*").eq("active", true).order("next_service"), s.from("equipment_logs").select("equipment_id,kind,logged_on,description,cost").order("logged_on", { ascending: false }).limit(200)]);
    const r = RESOURCES.equipment;
    body = <Section title="Equipment & vehicles" actions={<FormButton primary label="+ Add equipment" title="Add equipment" fields={r.fields} action={saveResource.bind(null, "equipment", null)} submitLabel="Add" />}>
      <Table head={["Equipment", "Next service", "History", ""]} rows={(eq ?? []).map((e) => { const d = daysBetween(today, e.next_service), hist = (logs ?? []).filter((l) => l.equipment_id === e.id).slice(0, 3);
        const wf = (kind: "service" | "repair") => [{ name: "date", label: "Date", type: "date" as const, def: today }, { name: "desc", label: "What was done", required: true, wide: true }, { name: "cost", label: "Cost (₹)", type: "number" as const, min: 0, def: 0 }, ...(kind === "service" ? [{ name: "next", label: "Next service due", type: "date" as const, required: true, def: addDays(today, 90) }] : [])];
        return [<span className="n" key="n">{e.name}<small>{e.kind} · last {fmtDay(e.last_service)}</small></span>, <span key="d">{fmtDay(e.next_service)} <Pill c={d < 0 ? "out" : d <= 14 ? "low" : "ok"} t={d < 0 ? `${-d} d overdue` : `in ${d} d`} /></span>,
          hist.length ? <small key="h">{hist.map((h) => `${fmtDay(h.logged_on)} ${h.kind}${Number(h.cost) ? ` ${money(h.cost)}` : ""}`).join(" · ")}</small> : "—",
          <div className="act" key="a"><FormButton small primary label="Service" title={`Log service · ${e.name}`} fields={wf("service")} action={logWork.bind(null, e.id, "service")} /><FormButton small label="Repair" title={`Log repair · ${e.name}`} fields={wf("repair")} action={logWork.bind(null, e.id, "repair")} />
            <FormButton small label="Edit" title="Edit equipment" fields={r.fields} initial={e} action={saveResource.bind(null, "equipment", e.id)} /><ActionButton label="Archive" danger confirm={{ title: `Archive ${e.name}?` }} action={deleteResource.bind(null, "equipment", e.id, undefined)} /></div>]; })} empty="No equipment yet" />
    </Section>;
  } else {
    const { data: hy } = await s.from("hygiene_records").select("record_date,checks,completed_name").gte("record_date", addDays(today, -14)).order("record_date", { ascending: false });
    const t = (hy ?? []).find((h) => h.record_date === today);
    body = <><Section title={`Today · ${fmtDay(today)}`}><HygieneChecklist items={HYGIENE} initial={t?.checks ?? []} /></Section>
      <Section title="Last 14 days"><Table head={["Date", "Done", "By"]} rows={(hy ?? []).map((h) => { const n = (h.checks as boolean[]).filter(Boolean).length; return [fmtDay(h.record_date), <Pill key="p" c={n === HYGIENE.length ? "ok" : "low"} t={`${n}/${HYGIENE.length}`} />, h.completed_name ?? "—"]; })} empty="No checklists yet" /></Section></>;
  }
  return <View><Seg base="/operations" tabs={["Hygiene", "Equipment"]} current={tab} />{body}</View>;
}
