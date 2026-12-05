"use client";
import { useOptimistic, useTransition } from "react";
import { useToast } from "./Toast";
import type { Result } from "@/lib/action";

type P = { id: string; name: string; sub?: string };
/** Tap-to-mark list (attendance style). `toggle` is a server action already bound to its date. */
export function CheckList({ people, present, toggle, empty = "Nobody here yet" }: { people: P[]; present: string[]; toggle: (id: string, present: boolean) => Promise<Result>; empty?: string }) {
  const toast = useToast();
  const [, start] = useTransition();
  const [set, flip] = useOptimistic(new Set(present), (s, id: string) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <div className="card">
      {people.map((p) => (
        <label key={p.id} className="row" style={{ cursor: "pointer" }}>
          <div className="g"><b>{p.name}</b>{p.sub && <small>{p.sub}</small>}</div>
          <input type="checkbox" checked={set.has(p.id)} style={{ width: 22, height: 22, accentColor: "var(--brand)" }} aria-label={`${p.name} present`}
            onChange={() => start(async () => { const will = !set.has(p.id); flip(p.id); const r = await toggle(p.id, will); if (!r.ok) toast(r.error); })} />
        </label>
      ))}
      {!people.length && <div className="empty">{empty}</div>}
      <div className="row"><b>{set.size} of {people.length} present</b></div>
    </div>
  );
}
