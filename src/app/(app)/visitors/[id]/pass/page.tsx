import Image from "next/image";
import { notFound } from "next/navigation";
import { requireMe, FRONT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage";
import { fmtLong, fmtTime, istDate } from "@/lib/dates";
import { PrintButton } from "@/components/ActionButton";

export default async function Pass({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(FRONT, "/visitors");
  const { id } = await params;
  const s = await sb();
  const { data: v } = await s.from("visitors").select("*").eq("id", id).single();
  if (!v) notFound();
  const photo = await signedUrl("visitor-photos", v.photo_path);
  return (
    <div className="view on" style={{ alignItems: "center" }}>
      <PrintButton />
      <div className="card" style={{ width: 340, textAlign: "center", padding: 24 }}>
        <Image src="/logo.webp" alt="" width={120} height={54} style={{ height: "auto" }} />
        <div style={{ letterSpacing: ".18em", fontSize: 11, fontWeight: 700, color: "var(--dim)", margin: "8px 0" }}>VISITOR PASS</div>
        {photo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={photo} alt="" style={{ width: 110, height: 110, borderRadius: 12, objectFit: "cover" }} />}
        <h2 style={{ margin: "10px 0 2px" }}>{v.name}</h2>
        <div className="mono" style={{ fontSize: 22, fontWeight: 700 }}>#{v.pass_no}</div>
        <p style={{ margin: "10px 0 0", fontSize: 13 }}>{v.purpose} · to meet {v.host}<br />{v.people} {v.people > 1 ? "people" : "person"}<br />{v.checked_in_at ? `${fmtLong(istDate(new Date(v.checked_in_at)))} · ${fmtTime(v.checked_in_at)}` : ""}</p>
      </div>
    </div>
  );
}
