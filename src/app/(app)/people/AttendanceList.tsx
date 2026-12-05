"use client";
import { useOptimistic, useTransition } from "react";
import { setAttendance } from "./actions";
import { useToast } from "@/components/Toast";

type B = { id: string; name: string; category: string };
export function AttendanceList({ people, present, date, meal }: { people: B[]; present: string[]; date: string; meal: string }) {
  const toast = useToast();
  const [, start] = useTransition();
  const [set, flip] = useOptimistic(new Set(present), (s, id: string) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <div className="card">{people.map((p) => (
      <label key={p.id} className="row" style={{ cursor: "pointer" }}>
        <div className="g"><b>{p.name}</b><small>{p.category}</small></div>
        <input type="checkbox" checked={set.has(p.id)} style={{ width: 22, height: 22, accentColor: "var(--brand)" }}
          onChange={() => start(async () => { const will = !set.has(p.id); flip(p.id); const r = await setAttendance(p.id, date, meal, will); if (!r.ok) toast(r.error); })} />
      </label>))}
      {!people.length && <div className="empty">No beneficiaries yet</div>}
      <div className="row"><b>{set.size} of {people.length} present</b></div>
    </div>
  );
}
