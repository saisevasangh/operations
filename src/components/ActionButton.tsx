"use client";
import { useState, useTransition } from "react";
import { Modal } from "./Modal";
import { useToast } from "./Toast";
import { Spinner } from "./Spinner";
import type { Result } from "@/lib/action";

/** One-click server action with optional confirmation and a friendly error toast. */
export function ActionButton({ label, action, confirm, confirmLabel, small = true, primary, danger }: {
  label: string; action: () => Promise<Result<unknown>>; confirm?: { title: string; body?: string };
  confirmLabel?: string; small?: boolean; primary?: boolean; danger?: boolean;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState(false);
  const go = () => start(async () => { const r = await action(); toast(r.ok ? (r.msg ?? "Done") : r.error); setAsk(false); });
  return (
    <>
      <button type="button" className={"btn" + (small ? " s" : "") + (primary ? " p" : "")} style={danger ? { color: "var(--bad)" } : undefined}
        disabled={pending} aria-busy={pending} onClick={() => (confirm ? setAsk(true) : go())}>{pending ? <><Spinner />{label}</> : label}</button>
      {ask && confirm && (
        <Modal title={confirm.title} sub={confirm.body} onClose={() => setAsk(false)}>
          <div className="mf">
            <button className="btn" disabled={pending} onClick={() => setAsk(false)}>Cancel</button>
            <button className="btn p" disabled={pending} aria-busy={pending} onClick={go}>{pending ? <><Spinner />Working…</> : (confirmLabel ?? label)}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PrintButton({ label = "Print / Save as PDF" }: { label?: string }) {
  return <button className="btn p noprint" onClick={() => window.print()}>{label}</button>;
}

export function LinkButton({ href, label, primary }: { href: string; label: string; primary?: boolean }) {
  return <a className={"btn s" + (primary ? " p" : "")} href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
}
