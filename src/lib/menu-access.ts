import "server-only";
import { cache } from "react";
import { sb } from "./supabase/server";
import { NAV } from "./nav";
import type { Role } from "./auth-roles";

/** Home and Settings are always available; every other menu item can be switched off per role by an admin. */
export const ALWAYS_ON = ["/", "/settings"];
export const CONFIGURABLE_ROLES: Role[] = ["director", "kitchen", "frontdesk", "accountant", "donor", "volunteer"];
export const configurableItems = () => NAV.filter((n) => !ALWAYS_ON.includes(n.href));

/** Menu items an admin has hidden for this role. Admin is never restricted (so nobody can lock themselves out). */
export const getHidden = cache(async (role: Role): Promise<Set<string>> => {
  if (role === "admin") return new Set();
  const s = await sb();
  const { data } = await s.from("menu_hidden").select("href").eq("role", role);
  return new Set((data ?? []).map((r: { href: string }) => r.href));
});
