import "server-only";
import { env } from "./env";

/** Cloudflare Turnstile check. If no secret is configured the check is skipped (rate limits still apply). */
export async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = env().TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret, response: token, remoteip: ip }) });
    return ((await r.json()) as { success?: boolean }).success === true;
  } catch { return false; }
}
