"use client";
import { useState, useTransition } from "react";
import { useToast } from "./Toast";
import { Spinner } from "./Spinner";
import type { Result } from "@/lib/action";

type Item = { href: string; label: string; roles: string[] };
/** Admin screen: tick the menu items each role should see. Unticked = hidden. Admin always sees everything. */
export function MenuAccessForm({ roles, items, hidden, save }: {
  roles: string[]; items: Item[]; hidden: string[];
  save: (h: { role: string; href: string }[]) => Promise<Result>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [off, setOff] = useState(new Set(hidden));
  const key = (r: string, h: string) => `${r}|${h}`;
  const flip = (k: string) => setOff((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const submit = () => start(async () => {
    const h = [...off].map((k) => { const [role, href] = k.split("|"); return { role, href }; });
    const r = await save(h);
    toast(r.ok ? (r.msg ?? "Saved") : r.error);
  });
  return (
    <div>
      <div className="tw">
        <table>
          <thead><tr><th>Menu item</th>{roles.map((r) => <th key={r} style={{ textTransform: "capitalize" }}>{r}</th>)}</tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.href}>
                <td data-l="Menu item">{i.label}</td>
                {roles.map((r) => (
                  <td key={r} data-l={r}>
                    {i.roles.includes(r)
                      ? <input type="checkbox" checked={!off.has(key(r, i.href))} onChange={() => flip(key(r, i.href))} style={{ width: 20, height: 20, accentColor: "var(--brand)" }} aria-label={`${r} can see ${i.label}`} />
                      : <span style={{ color: "var(--dim)" }} title="This role never has access to this area">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="act" style={{ marginTop: 12 }}><button className="btn p" type="button" onClick={submit} disabled={pending}>{pending ? <><Spinner />Saving…</> : "Save menu access"}</button></div>
    </div>
  );
}
