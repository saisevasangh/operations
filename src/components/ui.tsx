import Link from "next/link";
import type { ReactNode } from "react";

export const Pill = ({ t, c = "" }: { t: ReactNode; c?: "" | "ok" | "low" | "out" }) => <span className={"pill " + c}>{t}</span>;

export function Kpis({ items }: { items: [string, ReactNode, ReactNode?][] }) {
  return (
    <div className="kpis">
      {items.map(([l, v, s]) => (
        <div className="k" key={l} style={{ cursor: "default" }}><small>{l}</small><b>{v}</b>{s != null && <em>{s}</em>}</div>
      ))}
    </div>
  );
}

/** Tabs driven by ?tab= so pages stay server-rendered and deep-linkable. */
export function Seg({ base, tabs, current, param = "tab" }: { base: string; tabs: string[]; current: string; param?: string }) {
  return (
    <div className="seg">
      {tabs.map((t) => (
        <Link key={t} href={`${base}?${param}=${encodeURIComponent(t)}`} className={t === current ? "on" : ""} style={{ textDecoration: "none" }}>
          <button type="button" className={t === current ? "on" : ""}>{t}</button>
        </Link>
      ))}
    </div>
  );
}

export const Section = ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) => (
  <div><div className="sh"><h2>{title}</h2><div className="act">{actions}</div></div>{children}</div>
);

export function Table({ head, rows, empty = "Nothing here yet" }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  return (
    <div className="tw">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-l={head[j]}>{c}</td>)}</tr>) : <tr><td colSpan={head.length} className="empty">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
export const View = ({ children }: { children: ReactNode }) => <div className="view on">{children}</div>;
export const Row = ({ main, sub, right }: { main: ReactNode; sub?: ReactNode; right?: ReactNode }) => (
  <div className="row"><div className="g"><b>{main}</b>{sub && <small>{sub}</small>}</div>{right}</div>
);
