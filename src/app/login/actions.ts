"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sb } from "@/lib/supabase/server";
import { clientIp, limit } from "@/lib/ratelimit";
import { env } from "@/lib/env";

const creds = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export type LoginState = { error?: string; sent?: boolean } | undefined;

export async function signIn(_: LoginState, form: FormData): Promise<LoginState> {
  const p = creds.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const h = await headers();
  // Throttle per IP+email so a password can't be brute-forced, without locking out everyone behind one NAT.
  const rl = await limit("login", `${clientIp(h)}:${p.data.email}`);
  if (!rl.ok) return { error: `Too many attempts. Try again in ${Math.ceil(rl.retryAfter / 60)} min.` };
  const s = await sb();
  const { error } = await s.auth.signInWithPassword(p.data);
  if (error) return { error: "Email or password is incorrect." };
  const next = String(form.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function forgot(_: LoginState, form: FormData): Promise<LoginState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email" };
  const h = await headers();
  const rl = await limit("login", `reset:${clientIp(h)}`);
  if (!rl.ok) return { error: "Too many requests. Try again later." };
  const s = await sb();
  const site = env().NEXT_PUBLIC_SITE_URL ?? "";
  await s.auth.resetPasswordForEmail(email.data, { redirectTo: `${site}/auth/callback?next=/settings` });
  return { sent: true };   // same answer whether or not the account exists
}
