"use client";
import { useActionState, useState } from "react";
import { Spinner } from "@/components/Spinner";
import { resetPassword } from "./actions";

export function ResetForm() {
  const [st, act, pending] = useActionState(resetPassword, undefined);
  const [show, setShow] = useState(false);
  const t = show ? "text" : "password";
  return (
    <form action={act}>
      <label className="f">New password<input name="password" type={t} required minLength={10} autoComplete="new-password" autoFocus /></label>
      <label className="f">Confirm new password<input name="confirm" type={t} required minLength={10} autoComplete="new-password" /></label>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, margin: "4px 0 10px" }}>
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} style={{ width: 16, height: 16 }} />Show passwords
      </label>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "0 0 10px" }}>At least 10 characters. After saving you will be asked to sign in again.</p>
      {st?.error && <p role="alert" style={{ color: "var(--bad)", fontWeight: 600, fontSize: 13 }}>{st.error}</p>}
      <button className="btn p" style={{ width: "100%", padding: 12 }} disabled={pending} aria-busy={pending}>{pending ? <><Spinner />Saving…</> : "Set new password"}</button>
    </form>
  );
}
