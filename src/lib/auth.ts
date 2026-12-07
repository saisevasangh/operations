import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { sb } from "./supabase/server";
import { getHidden } from "./menu-access";

import { ALL, BOSS, BUY, DON, FIN, FRONT, GIVE, KIT, PEOPLE, type Role } from "./auth-roles";
export { ALL, BOSS, BUY, DON, FIN, FRONT, GIVE, KIT, PEOPLE };
export type { Role };
export type Me = { id: string; name: string; role: Role };


/** The signed-in user's profile, resolved by the database (whoami) so a disabled account is locked out at once. */
export const getMe = cache(async (): Promise<Me | null> => {
  const s = await sb();
  const { data } = await s.rpc("whoami");
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { id: row.id, name: row.full_name || "User", role: row.role as Role } : null;
});

/** `menu` is the sidebar item this page belongs to; if an admin has hidden it for the user's role, the page is closed too. */
export async function requireMe(roles?: Role[], menu?: string): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/auth/signout?next=" + encodeURIComponent("/login?e=disabled"));
  if (roles && !roles.includes(me.role)) redirect("/?denied=1");
  if (menu && (await getHidden(me.role)).has(menu)) redirect("/?denied=1");
  return me;
}
