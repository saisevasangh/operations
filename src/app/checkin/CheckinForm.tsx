"use client";
import { Guards, usePublicSubmit } from "@/components/PublicForm";
import { PURPOSES } from "@/lib/constants";

export function CheckinForm() {
  const { busy, error, done, submit } = usePublicSubmit("/api/public/checkin");
  if (done) return <div style={{ textAlign: "center" }}><h2 style={{ color: "var(--good)" }}>You are checked in ✓</h2><p>Your pass number is <b className="mono" style={{ fontSize: 22 }}>#{String(done.pass ?? "")}</b></p><p style={{ color: "var(--dim)" }}>Please show this to the front desk. Thank you for visiting!</p></div>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); submit(Object.fromEntries(f.entries()), e.currentTarget); }}>
      <label className="f">Your name<input name="name" required maxLength={100} autoComplete="name" /></label>
      <label className="f">Phone<input name="phone" type="tel" required maxLength={18} autoComplete="tel" inputMode="tel" /></label>
      <div className="fg"><label className="f">People<input name="people" type="number" min={1} max={50} defaultValue={1} required /></label>
        <label className="f">Purpose<select name="purpose" required>{PURPOSES.map((p) => <option key={p}>{p}</option>)}</select></label></div>
      <label className="f">Meeting whom (optional)<input name="host" maxLength={80} /></label>
      <Guards />
      {error && <p role="alert" style={{ color: "var(--bad)", fontWeight: 600 }}>{error}</p>}
      <button className="btn p" style={{ width: "100%", padding: 13 }} disabled={busy}>{busy ? "Checking in…" : "Check in"}</button>
    </form>
  );
}
