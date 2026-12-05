import Link from "next/link";
import { headers } from "next/headers";
import { requireMe, FRONT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { FormButton } from "@/components/FormModal";
import { ActionButton, LinkButton } from "@/components/ActionButton";
import { Pill, Table, View, Section, Kpis } from "@/components/ui";
import { Qr } from "@/components/Qr";
import { addDays, fmtDay, fmtHour, fmtLong, istHourNow, todayIST } from "@/lib/dates";
import { DONATION_TYPES, SLOTS, opt } from "@/lib/constants";
import { waLink } from "@/lib/format";
import { createBooking, setBookingStatus } from "./actions";

export default async function Bookings({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  await requireMe(FRONT, "/bookings");
  const today = todayIST();
  const sp = await searchParams;
  const sel = sp.d ?? today, month = (sp.m ?? sel.slice(0, 7));
  const first = `${month}-01`, dow = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const prev = addDays(first, -1).slice(0, 7), next = addDays(first, 32).slice(0, 7);
  const s = await sb();
  const { data } = await s.from("donor_bookings").select("*").eq("status", "confirmed").gte("visit_date", addDays(today, -1)).order("visit_date").order("slot_hour").limit(400);
  const all = data ?? [];
  const by = new Map<string, number>(); all.forEach((x) => by.set(x.visit_date, (by.get(x.visit_date) ?? 0) + 1));
  const taken = new Map(all.filter((x) => x.visit_date === sel).map((x) => [x.slot_hour, x]));
  const free = SLOTS.filter((h) => !taken.has(h) && !(sel < today || (sel === today && h <= istHourNow())));
  const h = await headers(); const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("host")}`;
  const tomorrow = all.filter((x) => x.visit_date === addDays(today, 1));
  const fields = (slot?: number) => [{ name: "name", label: "Donor name", required: true, wide: true }, { name: "phone", label: "Phone", type: "tel" as const },
    { name: "guests", label: "Guests", type: "number" as const, min: 1, step: "1", def: 1, required: true }, { name: "donation_type", label: "Donation type", type: "select" as const, options: opt(DONATION_TYPES), required: true },
    { name: "visit_date", label: "Date", type: "date" as const, def: sel, required: true },
    { name: "slot_hour", label: "Time slot", type: "select" as const, required: true, def: String(slot ?? free[0] ?? 9), options: SLOTS.map((x) => ({ value: String(x), label: fmtHour(x) })) }];
  return (
    <View>
      <Kpis items={[["Upcoming bookings", String(all.filter((x) => x.visit_date >= today).length)], ["Tomorrow", String(tomorrow.length), "visits"]]} />
      <div className="cols">
        <div className="card">
          <div className="sh"><h2>{new Date(`${first}T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
            <div className="act"><Link className="btn s" href={`/bookings?m=${prev}`}>‹</Link><Link className="btn s" href={`/bookings?m=${next}`}>›</Link></div></div>
          <div className="cal">{["M", "T", "W", "T", "F", "S", "S"].map((x, i) => <div className="dn" key={i}>{x}</div>)}
            {Array.from({ length: dow }, (_, i) => <div key={"e" + i} />)}
            {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, "0")}`, n = by.get(d) ?? 0;
              return <Link key={d} href={`/bookings?m=${month}&d=${d}`} className={"dd" + (d === today ? " tod" : "") + (d === sel ? " sel" : "") + (d < today ? " past" : "")} style={{ textDecoration: "none", color: "inherit" }}>{i + 1}{n > 0 && <b>{n}</b>}</Link>; })}</div>
        </div>
        <Section title={fmtLong(sel)} actions={free.length ? <FormButton primary label="+ Book" title="Book a donor visit" fields={fields()} action={createBooking} submitLabel="Confirm booking" /> : null}>
          <div className="card">{SLOTS.map((hr) => { const b = taken.get(hr);
            return <div className="row" key={hr}><div className="g"><b>{fmtHour(hr)}</b>{b && <small>{b.name} · {b.donation_type} · {b.guests} guest{b.guests > 1 ? "s" : ""}</small>}</div>
              {b ? <div className="act">{waLink(b.phone, `Namaste ${b.name} 🙏 Reminder: your visit to Sai Seva Sangh is on ${fmtDay(b.visit_date)} at ${fmtHour(b.slot_hour)}.`) && <LinkButton href={waLink(b.phone, `Namaste ${b.name} 🙏 Reminder: your visit to Sai Seva Sangh is on ${fmtDay(b.visit_date)} at ${fmtHour(b.slot_hour)}. We look forward to meeting you!`)!} label="Remind" />}
                <ActionButton label="Visited" action={setBookingStatus.bind(null, b.id, b.visit_date, "completed")} />
                <ActionButton label="Cancel" danger confirm={{ title: "Cancel this booking?" }} action={setBookingStatus.bind(null, b.id, b.visit_date, "cancelled")} /></div>
                : free.includes(hr) ? <FormButton small label="Book" title={`Book ${fmtHour(hr)}`} fields={fields(hr)} action={createBooking} submitLabel="Confirm booking" /> : <Pill t="Unavailable" />}</div>; })}</div>
        </Section>
      </div>
      <Section title="Self-service booking link">
        <div className="card" style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}><Qr text={`${base}/book`} size={120} />
          <div><b>{base}/book</b><p style={{ margin: "6px 0 0", color: "var(--dim)", fontSize: 13 }}>Share with donors. They pick a free slot themselves; double-booking is impossible.</p></div></div>
      </Section>
      <Section title="Upcoming">
        <Table head={["When", "Donor", "Type", "Guests"]} rows={all.filter((x) => x.visit_date >= today).slice(0, 40).map((x) => [`${fmtDay(x.visit_date)} · ${fmtHour(x.slot_hour)}`, <span className="n" key="n">{x.name}<small>{x.phone ?? ""}{x.source === "public" ? " · online" : ""}</small></span>, x.donation_type, String(x.guests)])} empty="No upcoming bookings" />
      </Section>
    </View>
  );
}
