import { requireMe, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { LinkButton } from "@/components/ActionButton";
import { View, Section } from "@/components/ui";
import { money, waShare } from "@/lib/format";

export default async function Outreach() {
  const me = await requireMe(BOSS, "/outreach");
  const s = await sb();
  const { data } = await s.from("inventory_items").select("name,unit,qty,reorder_at,price").eq("active", true);
  const need = (data ?? []).filter((i) => Number(i.qty) <= Number(i.reorder_at)).map((i) => ({ ...i, q: Math.max(1, Math.ceil(Number(i.reorder_at) * 2 - Number(i.qty))) }));
  const text = "🙏 Sai Seva Sangh needs your help this week:\n" + need.map((i) => `• ${i.name}: ${i.q} ${i.unit} (≈ ${money(i.q * Number(i.price))})`).join("\n") + "\nWhatever you can share will feed many. Thank you!";
  return <View><Section title="Campaigns"><ResourcePage rkey="campaigns" role={me.role} /></Section>
    <Section title="This week’s wishlist" actions={need.length ? <LinkButton primary href={waShare(text)} label="Share wishlist on WhatsApp" /> : null}>
      <div className="card" style={{ padding: 16 }}>{need.length ? need.map((i) => <div key={i.name}>• {i.name}: {i.q} {i.unit}</div>) : "Stock is healthy. Nothing to request."}</div></Section></View>;
}
