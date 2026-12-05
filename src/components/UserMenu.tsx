"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Spinner } from "./Spinner";

/** Avatar dropdown: who you are, a link to My account, and Sign out (with a visible "Signing out…" state). */
export function UserMenu({ name, role }: { name: string; role: string }) {
  const [open, setOpen] = useState(false);
  const [out, setOut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const initials = name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase() || "U";

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  useEffect(() => { // coming back with the Back button should not show a stale "Signing out…"
    const show = () => setOut(false);
    addEventListener("pageshow", show);
    return () => removeEventListener("pageshow", show);
  }, []);

  return (
    <div className="um" ref={box}>
      <button type="button" className="um-trg" aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`} onClick={() => setOpen((o) => !o)}>
        <span style={{ fontSize: 12, color: "var(--dim)", textAlign: "right" }} className="who"><b>{name}</b><br />{role}</span>
        <span className="av">{initials}</span>
        <span className="um-ch" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="um-menu" role="menu">
          <div className="um-h"><b>{name}</b><small>{role}</small></div>
          <Link href="/settings" role="menuitem" className="um-i" onClick={() => setOpen(false)}>My account</Link>
          <form action="/auth/signout" method="post" onSubmit={() => { setOut(true); setTimeout(() => setOut(false), 15000); }}>
            <button className="um-i um-out" role="menuitem" disabled={out}>{out ? <><Spinner />Signing out…</> : "Sign out"}</button>
          </form>
        </div>
      )}
      {out && <div className="um-ov" role="status" aria-live="polite"><Spinner />Signing out…</div>}
    </div>
  );
}
