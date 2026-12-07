import Image from "next/image";
import { notFound } from "next/navigation";
import { requireMe, GIVE } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { fmtLong } from "@/lib/dates";
import { kindLabel, donorKindLabel } from "@/lib/constants";
import { money2, waLink } from "@/lib/format";
import { rupeesInWords } from "@/lib/words";
import { LinkButton, PrintButton } from "@/components/ActionButton";

export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(GIVE, "/donations");
  const { id } = await params;
  const s = await sb();
  const [{ data: d }, { data: cfg }] = await Promise.all([s.from("donations").select("*, donors(name,phone,address)").eq("id", id).single(), s.from("settings").select("*").single()]);
  if (!d || !cfg) notFound();
  const donor = d.donors as unknown as { name: string; phone: string | null; address: string | null };
  const inKind = d.kind === "in_kind";
  const tax = d.donor_kind === "foreign_fcra" ? "Received under the Foreign Contribution (Regulation) Act, 2010." : inKind ? "Acknowledgement of a donation in kind. Not eligible for deduction under Section 80G." : cfg.reg_80g ? cfg.tax_wording || `Donations are eligible for deduction under Section 80G. Registration: ${cfg.reg_80g}.` : "";
  const wa = waLink(donor.phone, `Namaste ${donor.name} 🙏 Thank you for your gift of ${money2(d.amount)} to ${cfg.org_name}. Receipt no. ${d.receipt_no} dated ${fmtLong(d.received_on)}.`);
  return (
    <div className="view on" style={{ alignItems: "center" }}>
      <div className="act noprint"><PrintButton />{wa && <LinkButton href={wa} label="Send thanks on WhatsApp" />}</div>
      <div className="card" style={{ width: "min(640px,100%)", padding: 32, position: "relative" }}>
        {d.voided_at && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 90, fontWeight: 800, color: "rgba(220,38,38,.18)", transform: "rotate(-18deg)", pointerEvents: "none" }}>VOID</div>}
        <div style={{ textAlign: "center" }}><Image src="/logo.webp" alt="" width={120} height={54} style={{ height: "auto" }} /><h2 style={{ margin: "6px 0 0" }}>{cfg.org_name}</h2><div style={{ letterSpacing: ".16em", fontSize: 11, fontWeight: 700, color: "var(--dim)" }}>DONATION RECEIPT</div></div>
        <div style={{ display: "flex", justifyContent: "space-between", margin: "22px 0 12px", fontSize: 13 }}><span>Receipt no: <b className="mono">{d.receipt_no}</b></span><span>Date: <b>{fmtLong(d.received_on)}</b></span></div>
        <p style={{ lineHeight: 1.7 }}>Received with thanks from <b>{donor.name}</b>{donor.address ? `, ${donor.address}` : ""}{d.pan ? <>, PAN <b className="mono">{d.pan}</b></> : ""}, the sum of <b>{money2(d.amount)}</b> ({rupeesInWords(Number(d.amount))}) {inKind ? "as a donation in kind" : <>by <b>{kindLabel(d.kind)}</b></>}{d.description ? <> towards <b>{d.description}</b></> : ""}.</p>
        <p style={{ fontSize: 12, color: "var(--dim)" }}>Donor type: {donorKindLabel(d.donor_kind)}{d.voided_at ? ` · VOIDED: ${d.void_reason}` : ""}</p>
        {tax && <p style={{ fontSize: 12, borderTop: "1px solid var(--line)", paddingTop: 10 }}>{tax}</p>}
        <div style={{ textAlign: "right", marginTop: 36, fontSize: 12 }}>Authorised signatory</div>
      </div>
    </div>
  );
}
