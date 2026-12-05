import "server-only";
import { NextResponse } from "next/server";
import { clientIp, limit } from "./ratelimit";
import { verifyTurnstile } from "./turnstile";
import { once } from "./cache";

const json = (b: object, status = 200, h?: Record<string, string>) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store", ...h } });
export { json };

/** Common guard for anonymous POSTs: size, rate limit, honeypot, Turnstile, idempotency. */
export async function guardPublicPost(req: Request, name: "publicBook" | "publicCheckin") {
  const ip = clientIp(req.headers);
  const rl = await limit(name, ip);
  if (!rl.ok) return { res: json({ error: "Too many requests. Please try again in a few minutes." }, 429, { "Retry-After": String(rl.retryAfter) }) };
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 10_000) return { res: json({ error: "Request too large." }, 413) };
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return { res: json({ error: "Invalid request." }, 400) }; }
  // Honeypot: real people never fill the hidden "website" field. Pretend success so bots learn nothing.
  if (body.website) return { res: json({ ok: true }) };
  if (!(await verifyTurnstile(typeof body.turnstile === "string" ? body.turnstile : undefined, ip))) return { res: json({ error: "Verification failed. Please refresh and try again." }, 400) };
  const rid = typeof body.requestId === "string" && /^[\w-]{8,64}$/.test(body.requestId) ? body.requestId : null;
  if (rid && !(await once(`idem:${name}:${rid}`, 600))) return { res: json({ ok: true, duplicate: true }) };
  return { body, ip };
}
