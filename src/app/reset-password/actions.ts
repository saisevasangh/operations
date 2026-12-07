"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sb } from "@/lib/supabase/server";
import { clientIp, limit } from "@/lib/ratelimit";
import { checkNewPassword } from "@/lib/password";

export type ResetState = { error?: string } | undefined;

/** Sets the new password for the person who opened the emailed link, signs them out, and sends them to the login page. */
export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const bad = checkNewPassword(String(form.get("password") ?? ""), String(form.get("confirm") ?? ""));
  if (bad) return { error: bad };
  const rl = await limit("login", `pw:${clientIp(await headers())}`);
  if (!rl.ok) return { error: "Too many attempts. Try again in a few minutes." };
  const s = await sb();
  const { data } = await s.auth.getUser();
  if (!data.user) redirect("/login?e=link");   // link expired or already used
  const { error } = await s.auth.updateUser({ password: String(form.get("password")) });
  if (error) {
    return { error: /different|same/i.test(error.message) ? "Choose a password different from your old one." : "Could not update the password. Request a new reset link and try again." };
  }
  await s.auth.signOut();
  redirect("/login?reset=1");
}
