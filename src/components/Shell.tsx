import Image from "next/image";
import Link from "next/link";
import type { Me } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { Topbar } from "./Topbar";
import { MobileNav } from "./MobileNav";
import { NavLink } from "./NavLink";
import { NavProgress } from "./NavProgress";

export function Shell({ me, hidden = [], children }: { me: Me; hidden?: string[]; children: React.ReactNode }) {
  const items = navFor(me.role, new Set(hidden));
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div className="shell">
      <NavProgress />
      <aside className="rail">
        <div className="brand">
          <Link href="/"><Image className="logo" src="/logo.webp" alt="Sai Seva Sangh" width={156} height={70} priority /></Link>
          <div className="bs">Operations</div>
        </div>
        {groups.map((g) => (
          <div key={g}>
            <div className="nl">{g}</div>
            {items.filter((i) => i.group === g).map((i) => <NavLink key={i.href} href={i.href}>{i.label}</NavLink>)}
          </div>
        ))}
      </aside>
      <div className="main">
        <Topbar name={me.name} role={me.role} />
        <div className="wrap">{children}</div>
      </div>
      <MobileNav items={items.map(({ href, short, icon }) => ({ href, short, icon }))} />
    </div>
  );
}
