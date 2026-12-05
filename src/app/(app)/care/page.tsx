import { requireMe, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { ActionButton } from "@/components/ActionButton";
import { Table, Pill, View, Section } from "@/components/ui";
import { fmtDay } from "@/lib/dates";
import { setConsent } from "./actions";

export default async function Care() {
  const me = await requireMe(BOSS, "/care");
  const s = await sb();
  const { data } = await s.from("beneficiaries").select("id,name,category,consent_on").eq("active", true).order("name");
  return (
    <View>
      <div className="hero" style={{ borderLeftColor: "var(--warn)" }}><b>Confidential.</b> Health information is visible only to admins and directors and every change is audit-logged.</div>
      <Section title="Care notes"><ResourcePage rkey="care" role={me.role} empty="No care notes yet" /></Section>
      <Section title="Consent to keep records"><Table head={["Beneficiary", "Category", "Consent", ""]} rows={(data ?? []).map((b) => [<span className="n" key="n">{b.name}</span>, b.category, b.consent_on ? <Pill key="c" c="ok" t={`Given ${fmtDay(b.consent_on)}`} /> : <Pill key="c" c="low" t="Not recorded" />,
        b.consent_on ? <ActionButton key="a" label="Withdraw" danger confirm={{ title: `Withdraw consent for ${b.name}?` }} action={setConsent.bind(null, b.id, false)} /> : <ActionButton key="a" label="Record consent" primary action={setConsent.bind(null, b.id, true)} />])} empty="No beneficiaries" /></Section>
    </View>
  );
}
