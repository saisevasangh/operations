"use client";
import { useMemo, useState } from "react";
import { FormButton, type FieldDef } from "./FormModal";
import { ActionButton } from "./ActionButton";
import { saveResource, deleteResource } from "@/app/(app)/resource-actions";
import type { Col } from "@/lib/resources";

type Row = Record<string, unknown> & { id: string };
const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
const inr = (n: unknown) => "₹" + Math.round(Number(n ?? 0)).toLocaleString("en-IN");
const dateFmt = (d: unknown) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");

function cell(c: Col, row: Row) {
  const v = get(row, c.key);
  const base = v == null || v === "" ? "—" : c.fmt === "money" ? inr(v) : c.fmt === "date" ? dateFmt(v) : c.fmt === "bool" ? (v ? "Yes" : "No") : c.fmt === "num" ? Number(v).toLocaleString("en-IN") : String(v);
  const body = c.fmt === "pill" ? <span className={"pill " + (["Verified", "Done"].includes(String(v)) ? "ok" : String(v) === "Pending" ? "low" : "")}>{base}</span> : c.strong ? <span className="n">{base}</span> : base;
  const sub = c.sub ? get(row, c.sub) : null;
  return <>{body}{sub ? <small>{String(sub)}</small> : null}</>;
}

export function ResourceTable({ rkey, singular, fields, cols, rows, canWrite, deleteMode, empty, addLabel }: {
  rkey: string; singular: string; fields: FieldDef[]; cols: Col[]; rows: Row[]; canWrite: boolean;
  deleteMode?: string; empty?: string; addLabel?: string;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rows.filter((r) => JSON.stringify(Object.values(r)).toLowerCase().includes(t)) : rows;
  }, [q, rows]);
  return (
    <>
      <div className="sh">
        <label className="cp" style={{ maxWidth: 320, flex: "0 1 320px" }}><i /><input placeholder={`Search ${singular}s…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></label>
        {canWrite && <FormButton primary label={addLabel ?? `+ Add ${singular}`} title={`Add ${singular}`} fields={fields} action={saveResource.bind(null, rkey, null)} submitLabel="Add" />}
      </div>
      <div className="tw">
        <table>
          <thead><tr>{cols.map((c) => <th key={c.key}>{c.label}</th>)}{canWrite && <th />}</tr></thead>
          <tbody>
            {shown.length ? shown.map((r) => (
              <tr key={r.id}>
                {cols.map((c) => <td key={c.key} data-l={c.label}>{cell(c, r)}</td>)}
                {canWrite && (
                  <td><div className="act">
                    <FormButton small label="Edit" title={`Edit ${singular}`} fields={fields} initial={r} action={saveResource.bind(null, rkey, r.id)} />
                    {deleteMode && <ActionButton label={deleteMode === "archive" ? "Archive" : "Delete"} danger
                      confirm={{ title: deleteMode === "archive" ? `Archive this ${singular}?` : `Delete this ${singular}?`, body: "The audit trail keeps a record." }}
                      action={deleteResource.bind(null, rkey, r.id, undefined)} />}
                  </div></td>
                )}
              </tr>
            )) : <tr><td colSpan={cols.length + 1} className="empty">{empty ?? `No ${singular}s yet`}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
