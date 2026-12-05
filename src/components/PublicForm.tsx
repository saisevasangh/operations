"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** Shared client for the two public pages: honeypot, idempotency id, optional Turnstile, friendly errors. */
export function usePublicSubmit(url: string) {
  const [state, setState] = useState<{ busy: boolean; error: string; done: Record<string, unknown> | null }>({ busy: false, error: "", done: null });
  const rid = useRef(typeof crypto !== "undefined" ? crypto.randomUUID() : "");
  async function submit(values: Record<string, unknown>, form: HTMLFormElement) {
    setState({ busy: true, error: "", done: null });
    const t = (form.querySelector('[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value;
    const website = (form.querySelector('[name="website"]') as HTMLInputElement | null)?.value;
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, requestId: rid.current, turnstile: t, website }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { rid.current = crypto.randomUUID(); setState({ busy: false, error: j.error ?? "Something went wrong.", done: null }); return false; }
      setState({ busy: false, error: "", done: j }); return true;
    } catch { rid.current = crypto.randomUUID(); setState({ busy: false, error: "No connection. Please try again.", done: null }); return false; }
  }
  return { ...state, submit };
}

export function Guards() {
  useEffect(() => {}, []);
  return (
    <>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
      {SITE_KEY && <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer /><div className="cf-turnstile" data-sitekey={SITE_KEY} style={{ margin: "10px 0" }} /></>}
    </>
  );
}
