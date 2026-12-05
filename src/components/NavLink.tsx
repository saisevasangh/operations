"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const p = usePathname();
  const on = href === "/" ? p === "/" : p === href || p.startsWith(href + "/");
  return <Link href={href} className={"ni" + (on ? " on" : "")} aria-current={on ? "page" : undefined} style={{ textDecoration: "none" }}>{children}</Link>;
}
