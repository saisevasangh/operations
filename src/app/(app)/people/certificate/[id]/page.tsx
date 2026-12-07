import Image from "next/image";
import { notFound } from "next/navigation";
import { requireMe, PEOPLE } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { fmtLong, todayIST } from "@/lib/dates";
import { PrintButton } from "@/components/ActionButton";

export default async function Certificate({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(PEOPLE, "/people");
  const { id } = await params;
  const s = await sb();
  const [{ data: v }, { data: sh }, { data: cfg }] = await Promise.all([s.from("volunteers").select("name").eq("id", id).single(), s.from("volunteer_shifts").select("hours").eq("volunteer_id", id).eq("status", "present"), s.from("settings").select("org_name").single()]);
  if (!v) notFound();
  const hours = (sh ?? []).reduce((a, x) => a + Number(x.hours ?? 0), 0);
  return (
    <div className="view on" style={{ alignItems: "center" }}><PrintButton />
      <div className="card" style={{ width: "min(700px,100%)", padding: 48, textAlign: "center", border: "6px double var(--brand)" }}>
        <Image src="/logo.webp" alt="" width={130} height={58} style={{ height: "auto" }} />
        <h1 style={{ letterSpacing: ".12em", fontSize: 24 }}>CERTIFICATE OF APPRECIATION</h1>
        <p>This is to certify that</p><h2 style={{ fontSize: 32, margin: "6px 0" }}>{v.name}</h2>
        <p style={{ lineHeight: 1.7 }}>has generously served <b>{hours} hours</b> as a volunteer at <b>{cfg?.org_name}</b>.<br />With heartfelt gratitude.</p>
        <p style={{ marginTop: 40, fontSize: 12 }}>{fmtLong(todayIST())}</p>
      </div></div>
  );
}
