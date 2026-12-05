"use client";
import { useEffect, useState } from "react";
import { Guards, usePublicSubmit } from "@/components/PublicForm";
import { DONATION_TYPES, SLOTS } from "@/lib/constants";

const hr = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;
const istToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export function BookForm() {
  const { busy, error, done, submit } = usePublicSubmit("/api/public/book");
  const [date, setDate] = useState(istToday());
  const [taken, setTaken] = useState<number[] | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  useEffect(() => {
    let live = true; setTaken(null); setSlot(null);
    fetch(`/api/public/slots?date=${date}`).then((r) => r.json()).then((j) => live && setTaken(j.taken ?? [])).catch(() => live && setTaken([]));
    return () => { live = false; };
  }, [date, done]);
  if (done) return <div style={{ textAlign: "center" }}><h2 style={{ color: "var(--good)" }}>Booked ✓</h2><p>We look forward to seeing you on <b>{date}</b> at <b>{slot != null ? hr(slot) : ""}</b>.</p></div>;
  const past = (h: number) => date === istToday() && h <= Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (slot == null) return; const f = new FormData(e.currentTarget); submit({ ...Object.fromEntries(f.entries()), visit_date: date, slot_hour: slot }, e.currentTarget); }}>
      <label className="f">Date<input type="date" value={date} min={istToday()} onChange={(e) => setDate(e.target.value)} required /></label>
      <div className="f">Time slot</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 12 }}>
        {SLOTS.map((h) => { const off = taken === null || taken.includes(h) || past(h);
          return <button type="button" key={h} disabled={off} onClick={() => setSlot(h)} className={"btn s" + (slot === h ? " p" : "")} style={off ? { textDecoration: "line-through", opacity: .45 } : undefined}>{hr(h)}</button>; })}
      </div>
      <label className="f">Your name<input name="name" required maxLength={100} autoComplete="name" /></label>
      <label className="f">Phone<input name="phone" type="tel" required maxLength={18} autoComplete="tel" /></label>
      <div className="fg"><label className="f">Guests<input name="guests" type="number" min={1} max={50} defaultValue={1} required /></label>
        <label className="f">Your contribution<select name="donation_type">{DONATION_TYPES.map((d) => <option key={d}>{d}</option>)}</select></label></div>
      <Guards />
      {error && <p role="alert" style={{ color: "var(--bad)", fontWeight: 600 }}>{error}</p>}
      <button className="btn p" style={{ width: "100%", padding: 13 }} disabled={busy || slot == null}>{busy ? "Booking…" : slot == null ? "Pick a time slot" : "Confirm booking"}</button>
    </form>
  );
}
