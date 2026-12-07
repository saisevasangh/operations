import Image from "next/image";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string; next?: string; reset?: string }> }) {
  const { e, next, reset } = await searchParams;
  if (e !== "disabled" && (await getMe())) redirect("/");
  const note = e === "disabled" ? "This account is switched off or not set up. Ask an admin." : e === "link" ? "That link has expired. Request a new one." : "";
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" style={{ width: "min(400px,100%)", padding: 28 }}>
        <Image src="/logo.webp" alt="Sai Seva Sangh" width={140} height={63} priority style={{ display: "block", margin: "0 auto 14px", height: "auto" }} />
        <h1 style={{ fontSize: 18, textAlign: "center", margin: "0 0 18px" }}>Sign in</h1>
        {reset === "1" && !note && <p role="status" style={{ color: "var(--good)", fontWeight: 600, fontSize: 13 }}>Password updated. Please sign in with your new password.</p>}
        {note && <p role="alert" style={{ color: "var(--bad)", fontWeight: 600, fontSize: 13 }}>{note}</p>}
        <LoginForm next={next} />
      </div>
    </div>
  );
}
