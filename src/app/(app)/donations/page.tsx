import Link from "next/link";
import { requireMe, FIN, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { FormButton } from "@/components/FormModal";
import { ActionButton, LinkButton } from "@/components/ActionButton";
import { Seg, Table, Pill, View, Section, Kpis } from "@/components/ui";
import { Qr } from "@/components/Qr";
import { fmtDay, fyOf, fyRange, todayIST } from "@/lib/dates";
import { DONATION_KINDS, DONOR_KINDS, donorKindLabel, kindLabel } from "@/lib/constants";
import { money, upiLink, waLink } from "@/lib/format";
import { RESOURCES } from "@/lib/resources";
import { saveResource } from "../resource-actions";
import { recordDonation, saveSponsor, stopSponsor, voidDonation } from "./actions";

const donationFields = [
  { name: "name", label: "Donor name", required: true, wide: true }, { name: "phone", label: "Phone", type: "tel" as const },
  { name: "amount", label: "Amount / value (₹)", type: "number" as const, min: 0.01, required: true },
  { name: "kind", label: "Received as", type: "select" as const, required: true, def: "upi", options: DONATION_KINDS.map(([value, label]) => ({ value, label })) },
  { name: "received_on", label: "Date", type: "date" as const, def: todayIST() },
  { name: "donor_kind", label: "Donor type", type: "select" as const, def: "individual", options: DONOR_KINDS.map(([value, label]) => ({ value, label })), required: true },
  { name: "pan", label: "PAN (for 80G)", maxLength: 10 }, { name: "description", label: "Purpose / note", wide: true },
];

export default async function Donations({ searchParams }: { searchParams: Promise<{ tab?: string; fy?: string; amt?: string; why?: string }> }) {
  const me = await requireMe(FIN);
  const sp = await searchParams, tab = sp.tab ?? "Donations";
  const today = todayIST(), month = today.slice(0, 7), fy = sp.fy ?? fyOf(today), rg = fyRange(fy);
  const s = await sb();
  const { data: cfg } = await s.from("settings").select("upi_id,org_name").single();

  let body;
  if (tab === "Donors") {
    const { data: donors } = await s.from("donors").select("*").order("name");
    const { data: dn } = await s.from("donations").select("donor_id,amount,received_on,kind").is("voided_at", null);
    const tot = new Map<string, { sum: number; last: string; n: number }>();
    (dn ?? []).forEach((x) => { const t = tot.get(x.donor_id) ?? { sum: 0, last: "", n: 0 }; t.sum += Number(x.amount); t.n++; if (x.received_on > t.last) t.last = x.received_on; tot.set(x.donor_id, t); });
    body = <Table head={["Donor", "Gifts", "Total", "Last gift", "PAN", ""]} rows={(donors ?? []).map((d) => { const t = tot.get(d.id);
      return [<span className="n" key="n">{d.name}<small>{d.phone ?? ""} · {donorKindLabel(d.kind)}</small></span>, String(t?.n ?? 0), money(t?.sum ?? 0), t ? fmtDay(t.last) : "—", d.pan ?? <Pill key="p" c="low" t="Missing" />,
        <div className="act" key="a"><Link className="btn s" href={`/donors/${d.id}`}>Impact</Link><FormButton small label="Edit" title="Edit donor" fields={RESOURCES.donors.fields} initial={d} action={saveResource.bind(null, "donors", d.id)} /></div>]; })} empty="No donors yet" />;
  } else if (tab === "Monthly sponsors") {
    const [{ data: sps }, { data: paid }] = await Promise.all([s.from("monthly_sponsors").select("id,amount,due_day,donor_id,donors(name,phone)").eq("active", true), s.from("donations").select("sponsor_id").eq("sponsor_month", month).is("voided_at", null)]);
    const done = new Set((paid ?? []).map((p) => p.sponsor_id)), dn = Number(today.slice(8));
    body = <Section title={`Monthly sponsors · ${month}`} actions={<FormButton primary label="+ Add sponsor" title="Add monthly sponsor" fields={[{ name: "name", label: "Name", required: true, wide: true }, { name: "phone", label: "Phone", type: "tel" }, { name: "amount", label: "Monthly amount (₹)", type: "number", min: 1, required: true }, { name: "due_day", label: "Due day of month", type: "number", min: 1, max: 28, step: "1", def: 5, required: true }]} action={saveSponsor.bind(null, null)} submitLabel="Add" />}>
      <Table head={["Sponsor", "Amount", "Due", "This month", ""]} rows={(sps ?? []).map((x) => { const d = x.donors as unknown as { name: string; phone: string | null }, paidNow = done.has(x.id), late = !paidNow && dn > x.due_day;
        const wa = waLink(d.phone, `Namaste ${d.name} 🙏 A gentle reminder for your monthly seva of ${money(x.amount)}. ${cfg?.upi_id ? `Pay by UPI: ${upiLink(cfg.upi_id, cfg.org_name, Number(x.amount))}` : ""} Thank you!`);
        return [<span className="n" key="n">{d.name}<small>{d.phone ?? ""}</small></span>, money(x.amount), `Day ${x.due_day}`, <Pill key="p" c={paidNow ? "ok" : late ? "out" : "low"} t={paidNow ? "Paid" : late ? "Overdue" : "Pending"} />,
          <div className="act" key="a">{!paidNow && <>{wa && <LinkButton href={wa} label="Remind" />}<FormButton small primary label="Mark paid" title={`Payment from ${d.name}`} fields={donationFields.map((f) => f.name === "name" ? { ...f, def: d.name } : f.name === "phone" ? { ...f, def: d.phone } : f.name === "amount" ? { ...f, def: Number(x.amount) } : f.name === "description" ? { ...f, def: `Monthly sponsorship ${month}` } : f)} action={recordDonation.bind(null, { sponsorId: x.id, month, donorId: x.donor_id })} submitLabel="Issue receipt" /></>}
            <FormButton small label="Edit" title="Edit sponsorship" fields={[{ name: "name", label: "Name", def: d.name, required: true, wide: true }, { name: "amount", label: "Monthly amount (₹)", type: "number", min: 1, required: true, def: Number(x.amount) }, { name: "due_day", label: "Due day", type: "number", min: 1, max: 28, step: "1", required: true, def: x.due_day }]} action={saveSponsor.bind(null, x.id)} />
            <ActionButton label="Stop" danger confirm={{ title: `Stop sponsorship from ${d.name}?` }} action={stopSponsor.bind(null, x.id)} /></div>]; })} empty="No monthly sponsors yet" />
    </Section>;
  } else if (tab === "Collect") {
    const amt = Number(sp.amt) || undefined;
    body = <Section title="Collect by UPI"><div className="card">
      {cfg?.upi_id ? <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}><Qr text={upiLink(cfg.upi_id, cfg.org_name, amt, sp.why)} size={200} />
        <div><b className="mono">{cfg.upi_id}</b>{amt && <p>Amount: <b>{money(amt)}</b></p>}
          <form style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}><input type="hidden" name="tab" value="Collect" /><input name="amt" type="number" min="1" placeholder="Amount (optional)" defaultValue={amt} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10 }} /><input name="why" placeholder="Purpose" defaultValue={sp.why} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10 }} /><button className="btn p">Update QR</button></form></div></div>
        : <p>Set the organisation’s UPI ID in <Link href="/settings">Settings</Link> to show a payment QR.</p>}</div></Section>;
  } else {
    const { data } = await s.from("donations").select("id,receipt_no,kind,amount,received_on,voided_at,void_reason,donors(name)").gte("received_on", rg.from).lte("received_on", rg.to).order("received_on", { ascending: false }).order("seq", { ascending: false }).limit(500);
    const rows = data ?? [], live = rows.filter((r) => !r.voided_at);
    const cash = live.filter((r) => r.kind !== "in_kind").reduce((a, r) => a + Number(r.amount), 0), kindv = live.filter((r) => r.kind === "in_kind").reduce((a, r) => a + Number(r.amount), 0);
    const y = Number(fy.slice(0, 4));
    body = <>
      <Kpis items={[[`Received ${fy}`, money(cash), "cash & online"], ["In-kind value", money(kindv)], ["Receipts", String(live.length)]]} />
      <div className="sh"><Seg base="/donations" param="fy" tabs={[`${y - 1}-${String(y).slice(2)}`, fy, `${y + 1}-${String(y + 2).slice(2)}`].filter((v, i, a) => a.indexOf(v) === i && v <= fyOf(today))} current={fy} />
        <div className="act"><FormButton primary label="+ Record donation" title="Record donation" sub="A numbered receipt is created automatically." fields={donationFields} action={recordDonation.bind(null, null)} submitLabel="Save & get receipt" /></div></div>
      <Table head={["Receipt", "Donor", "Date", "Type", "Amount", ""]} rows={rows.map((r) => [<span className="mono" key="r" style={r.voided_at ? { textDecoration: "line-through" } : undefined}>{r.receipt_no}</span>, <span className="n" key="n">{(r.donors as unknown as { name: string }).name}{r.voided_at && <small style={{ color: "var(--bad)" }}>VOID · {r.void_reason}</small>}</span>, fmtDay(r.received_on), kindLabel(r.kind), money(r.amount),
        <div className="act" key="a"><Link className="btn s" href={`/receipts/${r.id}`}>Receipt</Link>{!r.voided_at && BOSS.includes(me.role) && <FormButton small label="Void" title="Void this receipt?" sub="Use this for a mistaken entry. The receipt number stays on record, marked void." fields={[{ name: "reason", label: "Reason", required: true, wide: true }]} action={voidDonation.bind(null, r.id)} submitLabel="Void receipt" />}</div>])} empty="No donations in this year" />
    </>;
  }
  return <View><Seg base="/donations" tabs={["Donations", "Donors", "Monthly sponsors", "Collect"]} current={tab} />{body}</View>;
}
