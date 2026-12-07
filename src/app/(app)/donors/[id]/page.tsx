import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe, GIVE } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { Kpis, Table, View, Section } from "@/components/ui";
import { LinkButton } from "@/components/ActionButton";
import { fmtDay } from "@/lib/dates";
import { money, waLink } from "@/lib/format";

/** "Where did my money go?" — expenses paid from this donor's gifts. */
export default async function DonorImpact({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(GIVE, "/donations");
  const { id } = await params;
  const s = await sb();
  const { data: donor } = await s.from("donors").select("*").eq("id", id).single();
  if (!donor) notFound();
  const { data: gifts } = await s.from("donations").select("id,receipt_no,amount,received_on,kind").eq("donor_id", id).is("voided_at", null).order("received_on");
  const ids = (gifts ?? []).map((g) => g.id);
  const { data: ex } = ids.length ? await s.from("expenses").select("spent_on,category,vendor,amount,description").in("fund_donation_id", ids).is("deleted_at", null).order("spent_on") : { data: [] };
  const given = (gifts ?? []).reduce((a, g) => a + Number(g.amount), 0), spent = (ex ?? []).reduce((a, e) => a + Number(e.amount), 0);
  const msg = `Namaste ${donor.name} 🙏 Thank you for your ${money(given)} in gifts. ${money(spent)} has been used so far: ${(ex ?? []).slice(0, 6).map((e) => `${e.category} ${money(e.amount)}`).join(", ")}.`;
  const wa = waLink(donor.phone, msg);
  return (
    <View>
      <Section title={donor.name} actions={<><Link className="btn s" href="/donations?tab=Donors">← Donors</Link>{wa && <LinkButton primary href={wa} label="Share impact on WhatsApp" />}</>}>
        <Kpis items={[["Given", money(given)], ["Used so far", money(spent)], ["Unallocated", money(given - spent)]]} />
        <Table head={["Date", "Category", "Paid to", "Amount"]} rows={(ex ?? []).map((e) => [fmtDay(e.spent_on), e.category, e.vendor, money(e.amount)])} empty="No expenses are linked to this donor’s gifts yet" />
      </Section>
    </View>
  );
}
