"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV } from "@/lib/nav";

export function Topbar({ name, role }: { name: string; role: string }) {
  const p = usePathname();
  const title = NAV.find((n) => (n.href === "/" ? p === "/" : p.startsWith(n.href)))?.label ?? "Sai Seva Sangh";
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    f(); addEventListener("online", f); addEventListener("offline", f);
    return () => { removeEventListener("online", f); removeEventListener("offline", f); };
  }, []);
  const initials = name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase() || "U";
  return (
    <div className="top">
      <button className="btn" type="button" id="side" aria-label="Toggle sidebar" onClick={() => document.body.classList.toggle("noside")}>☰</button>
      <h1>{title}</h1>
      <span className="live">{online ? <><i />Online</> : <><i style={{ background: "var(--warn)", animation: "none" }} />Offline · changes will not save</>}</span>
      <span style={{ flex: 1 }} />
      <span style={{ fontSize: 12, color: "var(--dim)", textAlign: "right" }} className="who"><b>{name}</b><br />{role}</span>
      <form action="/auth/signout" method="post"><button className="av" title="Sign out" aria-label={`Sign out ${name}`} style={{ border: 0, cursor: "pointer" }}>{initials}</button></form>
    </div>
  );
}
