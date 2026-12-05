"use client";
import { useActionState, useState } from "react";
import { Spinner } from "@/components/Spinner";
import { forgot, signIn, type LoginState } from "./actions";

function Msg({ st }: { st: LoginState }) {
  if (st?.error) return <p role="alert" style={{ color: "var(--bad)", fontWeight: 600, fontSize: 13 }}>{st.error}</p>;
  if (st?.sent) return <p role="status" style={{ color: "var(--good)", fontWeight: 600, fontSize: 13 }}>If that email has an account, a reset link is on its way.</p>;
  return null;
}

function SignIn({ next }: { next?: string }) {
  const [st, act, pending] = useActionState(signIn, undefined);
  return (
    <form action={act}>
      <input type="hidden" name="next" value={next ?? "/"} />
      <label className="f">Email<input name="email" type="email" required autoComplete="username" autoFocus /></label>
      <label className="f">Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <Msg st={st} />
      <button className="btn p" style={{ width: "100%", padding: 12 }} disabled={pending}>{pending ? <><Spinner />Signing in…</> : "Sign in"}</button>
    </form>
  );
}

function Reset() {
  const [st, act, pending] = useActionState(forgot, undefined);
  return (
    <form action={act}>
      <label className="f">Email<input name="email" type="email" required autoComplete="username" autoFocus /></label>
      <Msg st={st} />
      <button className="btn p" style={{ width: "100%", padding: 12 }} disabled={pending}>{pending ? <><Spinner />Sending…</> : "Email me a reset link"}</button>
    </form>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [reset, setReset] = useState(false);
  return (
    <>
      {reset ? <Reset /> : <SignIn next={next} />}
      <p style={{ textAlign: "center", margin: "14px 0 0" }}>
        <button type="button" className="btn s" style={{ border: 0 }} onClick={() => setReset((r) => !r)}>{reset ? "Back to sign in" : "Forgot password?"}</button>
      </p>
    </>
  );
}
