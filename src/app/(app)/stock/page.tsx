import { requireMe, KIT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { FormButton } from "@/components/FormModal";
import { Seg, Table, Pill, View, Section, Kpis } from "@/components/ui";
import { RESOURCES } from "@/lib/resources";
import { saveResource, deleteResource } from "../resource-actions";
import { ActionButton } from "@/components/ActionButton";
import { moveStock } from "./actions";
import { fmtDay, fmtTime, todayIST, daysBetween } from "@/lib/dates";
import { money, waShare } from "@/lib/format";
import { opt } from "@/lib/constants";
import { LinkButton } from "@/components/ActionButton";

const status = (q: number, min: number) => (q <= 0 ? "out" : q <= min ? "low" : "ok") as "out" | "low" | "ok";
const LBL = { ok: "In stock", low: "Low", out: "Out" };

export default async function Stock({ searchParams }: { searchParams: Promise<{ tab?: string; f?: string }> }) {
  const me = await requireMe(KIT, "/stock");
  const { tab = "Stock", f = "All" } = await searchParams;
  const s = await sb();
  const { data: items } = await s.from("inventory_items").select("*").eq("active", true).order("name");
  const all = items ?? [];
  const r = RESOURCES.items, today = todayIST();
  const low = all.filter((i) => status(Number(i.qty), Number(i.reorder_at)) !== "ok");
  const shown = f === "All" ? all : all.filter((i) => LBL[status(Number(i.qty), Number(i.reorder_at))] === f);

  let body;
  if (tab === "Shopping list") {
    const L = low.map((i) => ({ i, q: Math.max(1, Math.ceil(Number(i.reorder_at) * 2 - Number(i.qty))) }));
    const total = L.reduce((a, x) => a + x.q * Number(x.i.price), 0);
    const text = "🛒 Sai Seva Sangh shopping list:\n" + L.map((x) => `• ${x.i.name}: ${x.q} ${x.i.unit}`).join("\n") + `\nEstimated: ${money(total)}`;
    body = <Section title={`Shopping list · est. ${money(total)}`} actions={L.length ? <LinkButton primary href={waShare(text)} label="Share on WhatsApp" /> : null}>
      <Table head={["Item", "Buy", "Rate", "Estimate"]} rows={L.map((x) => [<span className="n" key="n">{x.i.name}</span>, `${x.q} ${x.i.unit}`, money(x.i.price), money(x.q * Number(x.i.price))])} empty="Nothing needs buying 🎉" />
    </Section>;
  } else if (tab === "Movements") {
    const { data: m } = await s.from("stock_movements").select("id,kind,qty,reason,moved_on,note,created_at,inventory_items(name,unit)").order("created_at", { ascending: false }).limit(150);
    body = <Table head={["When", "Item", "Movement", "Reason", "Note"]} rows={(m ?? []).map((x) => { const it = x.inventory_items as unknown as { name: string; unit: string };
      return [`${fmtDay(x.moved_on)} · ${fmtTime(x.created_at)}`, <span className="n" key="i">{it.name}</span>, <span className="mono" key="q">{x.kind === "in" ? "+" : "−"}{x.qty} {it.unit}</span>, x.reason === "buy" ? "Purchased" : x.reason === "use" ? "Used in cooking" : x.reason === "waste" ? "Wastage" : x.reason, x.note ?? "—"]; })} />;
  } else {
    body = <>
      <div className="sh"><Seg base="/stock" param="f" tabs={["All", "Low", "Out"]} current={f} />
        <div className="act"><FormButton primary label="+ Add item" title="Add item" sub="Add an ingredient or supply to the kitchen." fields={r.fields} action={saveResource.bind(null, "items", null)} submitLabel="Add item" /></div></div>
      <Table head={["Item", "Stock", "Reorder at", "Expiry", "Status", "Update"]} rows={shown.map((i) => {
        const st = status(Number(i.qty), Number(i.reorder_at)), dl = i.expiry ? daysBetween(today, i.expiry) : null;
        return [<span className="n" key="n">{i.name}<small>{i.category} · {money(i.price)}/{i.unit}</small></span>,
          <><b className="mono">{i.qty} {i.unit}</b><div className="bar" style={{ marginTop: 5 }}><i className={st === "ok" ? "" : st} style={{ width: `${Math.min(100, Math.round((Number(i.qty) / Math.max(Number(i.reorder_at) * 2, 1)) * 100))}%` }} /></div></>,
          `${i.reorder_at} ${i.unit}`, i.expiry ? <span key="e">{fmtDay(i.expiry)}{dl != null && dl <= 7 && <Pill c="out" t={dl < 0 ? "Expired" : `${dl} d`} />}</span> : "—", <Pill key="s" c={st === "ok" ? "ok" : st} t={LBL[st]} />,
          <div className="act" key="a">
            <FormButton small primary label="+ In" title={`Stock in · ${i.name}`} sub={`Currently ${i.qty} ${i.unit}`} fields={[{ name: "qty", label: `Quantity (${i.unit})`, type: "number", required: true, min: 0.01 }, { name: "note", label: "Note", wide: true }]} action={moveStock.bind(null, i.id, "in")} submitLabel="Add stock" />
            <FormButton small label="− Out" title={`Stock out · ${i.name}`} sub={`Currently ${i.qty} ${i.unit}`} fields={[{ name: "qty", label: `Quantity (${i.unit})`, type: "number", required: true, min: 0.01 }, { name: "reason", label: "Reason", type: "select", required: true, def: "use", options: [{ value: "use", label: "Used in cooking" }, { value: "waste", label: "Wastage / spoiled" }, { value: "other", label: "Other" }] }, { name: "note", label: "Note", wide: true }]} action={moveStock.bind(null, i.id, "out")} submitLabel="Confirm" />
            <FormButton small label="Edit" title={`Edit ${i.name}`} fields={r.fields.filter((x) => !x.createOnly)} initial={i} action={saveResource.bind(null, "items", i.id)} />
            <ActionButton label="Archive" danger confirm={{ title: `Archive ${i.name}?`, body: "It disappears from lists; history is kept." }} action={deleteResource.bind(null, "items", i.id, undefined)} />
          </div>];
      })} empty="No items" />
    </>;
  }
  return (
    <View>
      <Kpis items={[["Items tracked", String(all.length)], ["Low or out", String(low.length), "need attention"], ["Stock value", money(all.reduce((a, i) => a + Number(i.qty) * Number(i.price), 0))]]} />
      <Seg base="/stock" tabs={["Stock", "Shopping list", "Movements"]} current={tab} />
      {body}
    </View>
  );
}
