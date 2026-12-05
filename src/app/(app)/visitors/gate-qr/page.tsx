import { headers } from "next/headers";
import { requireMe, FRONT } from "@/lib/auth";
import { Qr } from "@/components/Qr";
import { PrintButton } from "@/components/ActionButton";

export default async function GateQr() {
  await requireMe(FRONT, "/visitors");
  const h = await headers();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${h.get("host")}`;
  return (
    <div className="view on" style={{ alignItems: "center" }}>
      <PrintButton />
      <div className="card" style={{ textAlign: "center", padding: 28 }}>
        <h2 style={{ marginTop: 0 }}>Welcome to Sai Seva Sangh</h2>
        <p>Scan to check in. Visitors enter their own details.</p>
        <div style={{ display: "grid", placeItems: "center" }}><Qr text={`${base}/checkin`} size={260} /></div>
        <p className="mono" style={{ fontSize: 12 }}>{base}/checkin</p>
      </div>
    </div>
  );
}
