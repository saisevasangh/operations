"use client";
import { Spinner } from "@/components/Spinner";
import { useState, useTransition } from "react";
import { saveHygiene } from "./actions";
import { useToast } from "@/components/Toast";

export function HygieneChecklist({ items, initial }: { items: string[]; initial: boolean[] }) {
  const toast = useToast();
  const [c, setC] = useState(items.map((_, i) => initial[i] ?? false));
  const [pending, start] = useTransition();
  const done = c.filter(Boolean).length;
  return (
    <div className="card">
      {items.map((t, i) => (
        <label key={t} className="row" style={{ cursor: "pointer" }}>
          <div className="g"><b style={{ fontWeight: 500 }}>{t}</b></div>
          <input type="checkbox" checked={c[i]} onChange={() => setC(c.map((x, j) => (j === i ? !x : x)))} style={{ width: 22, height: 22, accentColor: "var(--brand)" }} />
        </label>))}
      <div className="row"><b>{done} of {items.length} done</b>
        <button className="btn p" disabled={pending} onClick={() => start(async () => { const r = await saveHygiene(c); toast(r.ok ? (r.msg ?? "Saved") : r.error); })}>{pending ? <><Spinner />Saving…</> : "Save checklist"}</button></div>
    </div>
  );
}
