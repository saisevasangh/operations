import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe, BUY } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { signedUrl } from "@/lib/storage";
import { Table, View, Section } from "@/components/ui";
import { PrintButton } from "@/components/ActionButton";
import { fmtDay } from "@/lib/dates";
import { money } from "@/lib/format";

export default async function PoView({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(BUY, "/purchasing");
  const { id } = await params;
  const s = await sb();
  const { data: po } = await s.from("purchase_orders").select("*, suppliers(name,phone), po_lines(qty,unit_price,inventory_items(name,unit)), goods_receipts(id,received_on,bill_no,bill_amount,bill_photo_path)").eq("id", id).single();
  if (!po) notFound();
  const L = po.po_lines as unknown as { qty: number; unit_price: number; inventory_items: { name: string; unit: string } }[];
  const G = po.goods_receipts as unknown as { id: string; received_on: string; bill_no: string | null; bill_amount: number; bill_photo_path: string | null }[];
  const photos = await Promise.all(G.map((g) => signedUrl("bills", g.bill_photo_path)));
  return (
    <View>
      <Section title={`PO-${String(po.po_no).padStart(3, "0")} · ${(po.suppliers as unknown as { name: string }).name}`} actions={<><Link className="btn s noprint" href="/purchasing">← Orders</Link><PrintButton label="Print" /></>}>
        <Table head={["Item", "Qty", "Rate", "Amount"]} rows={L.map((l) => [l.inventory_items.name, `${l.qty} ${l.inventory_items.unit}`, money(l.unit_price), money(Number(l.qty) * Number(l.unit_price))])} />
      </Section>
      <Section title="Goods received">
        <Table head={["Date", "Bill no.", "Bill amount", "Bill photo"]} rows={G.map((g, i) => [fmtDay(g.received_on), g.bill_no ?? "—", money(g.bill_amount), photos[i] ? <a key="p" href={photos[i]!} target="_blank" rel="noopener noreferrer">View bill</a> : "—"])} empty="Nothing received yet" />
      </Section>
    </View>
  );
}
