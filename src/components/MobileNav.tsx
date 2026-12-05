"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; short: string; icon: string };
export function MobileNav({ items }: { items: Item[] }) {
  const p = usePathname();
  const [more, setMore] = useState(false);
  const main = items.slice(0, 4), rest = items.slice(4);
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  return (
    <>
      <div className={"sheet" + (more ? " on" : "")}>
        {rest.map((i) => <Link key={i.href} href={i.href} onClick={() => setMore(false)} style={{ textDecoration: "none" }}><button type="button"><b style={{ display: "block", fontSize: 20, fontWeight: 400 }}>{i.icon}</b>{i.short}</button></Link>)}
      </div>
      <nav className="tabs" aria-label="Main">
        {main.map((i) => <Link key={i.href} href={i.href} onClick={() => setMore(false)} style={{ textDecoration: "none" }}><button type="button" className={on(i.href) ? "on" : ""}><b>{i.icon}</b>{i.short}</button></Link>)}
        {rest.length > 0 && <button type="button" className={more ? "on" : ""} onClick={() => setMore((m) => !m)}><b>⋯</b>More</button>}
      </nav>
    </>
  );
}
