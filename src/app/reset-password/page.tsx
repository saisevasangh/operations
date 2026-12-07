import Image from "next/image";
import { redirect } from "next/navigation";
import { sb } from "@/lib/supabase/server";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "Set new password" };
export default async function ResetPassword() {
  const { data } = await (await sb()).auth.getUser();
  if (!data.user) redirect("/login?e=link");   // opened without a valid reset link
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" style={{ width: "min(400px,100%)", padding: 28 }}>
        <Image src="/logo.webp" alt="Sai Seva Sangh" width={140} height={63} priority style={{ display: "block", margin: "0 auto 14px", height: "auto" }} />
        <h1 style={{ fontSize: 18, textAlign: "center", margin: "0 0 4px" }}>Set a new password</h1>
        <p style={{ textAlign: "center", fontSize: 13, color: "var(--dim)", margin: "0 0 18px" }}>{data.user.email}</p>
        <ResetForm />
      </div>
    </div>
  );
}
