import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sb } from "./supabase/server";
import { getMe, type Me, type Role } from "./auth";
import { friendly } from "./errors";
import { bustDashboards } from "./cache";
import { limit } from "./ratelimit";

export type Result<T = undefined> = { ok: true; msg?: string; data?: T } | { ok: false; error: string };
type Client = Awaited<ReturnType<typeof sb>>;
type Ctx = { s: Client; me: Me };

/** Throw the Supabase error (if any) so `run` can translate it; return data otherwise. */
export function must<T>(r: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

/**
 * Every mutation goes through here: authenticated, role-checked, rate-limited, errors made friendly,
 * pages revalidated, and the Redis dashboard cache dropped.
 */
export async function run<T = undefined>(
  roles: Role[] | null,
  fn: (c: Ctx) => Promise<{ msg?: string; data?: T } | void>,
): Promise<Result<T>> {
  try {
    const me = await getMe();
    if (!me) return { ok: false, error: "Please sign in again." };
    if (roles && !roles.includes(me.role)) return { ok: false, error: `Your role (${me.role}) is not allowed to do that. It needs: ${roles.join(" or ")}.` };
    const rl = await limit("writes", me.id);
    if (!rl.ok) return { ok: false, error: `Too many changes too quickly. Try again in ${rl.retryAfter}s.` };
    const out = (await fn({ s: await sb(), me })) ?? {};
    revalidatePath("/", "layout");
    await bustDashboards();
    return { ok: true, msg: out.msg, data: out.data as T };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Please check the form." };
    return { ok: false, error: friendly(e) };
  }
}

/** FormData → plain object (empty strings become undefined so optional fields behave). */
export function fd(form: FormData): Record<string, string | undefined> {
  const o: Record<string, string | undefined> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") o[k] = v.trim() === "" ? undefined : v.trim();
  return o;
}
export const num = (min = 0) => z.coerce.number({ message: "Enter a number" }).min(min, `Must be ${min} or more`);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date");
