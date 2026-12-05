import Link from "next/link";
import { requireMe, BUY } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { FormButton } from "@/components/FormModal";
import { ActionButton, LinkButton } from "@/components/ActionButton";
import { Seg, Table, Pill, View, Section } from "@/components/ui";
import { loadOptions } from "@/lib/options";
import { fmtDay, todayIST } from "@/lib/dates";
import { money, waShare } from "@/lib/format";
import { createPo, receivePo, cancelPo } from "./actions";

type Line = { id: string; qty: number; unit_price: number; item_id: string; inventory_items: { name: string; unit: string }; goods_receipt_lines: { qty: number }[] };

export default async function Purchasing({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe(BUY, "/purchasing");
  const { tab = "Orders" } = await searchParams;
  const s = await sb();
  if (tab === "Suppliers") return <View><Seg base="/purchasing" tabs={["Orders", "Suppliers"]} current={tab} /><ResourcePage rkey="suppliers" role={me.role} /></View>;
  const [{ data: pos }, sup, items, funds] = await Promise.all([
    s.from("purchase_orders").select("id,po_no,status,ordered_on,suppliers(name,phone),po_lines(id,qty,unit_price,item_id,inventory_items(name,unit),goods_receipt_lines(qty))").order("po_no", { ascending: false }).limit(100),
    loadOptions("suppliers"), loadOptions("items"), loadOptions("funds"),
  ]);
  const poFields = [{ name: "supplier_id", label: "Supplier", type: "select" as const, options: sup, required: true, wide: true },
    ...Array.from({ length: 6 }, (_, i) => [{ name: "i" + i, label: `Item ${i + 1}`, type: "select" as const, options: items }, { name: "q" + i, label: "Quantity", type: "number" as const, min: 0 }]).flat()];
  return (
    <View>
      <Seg base="/purchasing" tabs={["Orders", "Suppliers"]} current={tab} />
      <Section title="Purchase orders" actions={<FormButton primary label="+ New order" title="New purchase order" sub="Prices come from the supplier’s price list, else the item’s default." fields={poFields} action={createPo} submitLabel="Create order" />}>
        <Table head={["PO", "Supplier", "Date", "Total", "Status", ""]} rows={(pos ?? []).map((p) => {
          const L = p.po_lines as unknown as Line[], sp = p.suppliers as unknown as { name: string; phone: string | null };
          const total = L.reduce((a, l) => a + Number(l.qty) * Number(l.unit_price), 0);
          const open = L.map((l) => ({ l, due: Number(l.qty) - l.goods_receipt_lines.reduce((a, g) => a + Number(g.qty), 0) })).filter((x) => x.due > 0);
          const recvFields = [...open.map(({ l, due }) => ({ name: "q_" + l.id, label: `${l.inventory_items.name} (due ${due} ${l.inventory_items.unit})`, type: "number" as const, min: 0, def: due, step: "any" })),
            { name: "received_on", label: "Received on", type: "date" as const, def: todayIST() }, { name: "bill_amount", label: "Bill amount (₹)", type: "number" as const, min: 0, def: Math.round(open.reduce((a, x) => a + x.due * Number(x.l.unit_price), 0)) },
            { name: "bill_no", label: "Bill no." }, { name: "fund_donation_id", label: "Paid from", type: "select" as const, options: funds },
            { name: "photo", label: "Photo of bill", type: "file" as const, capture: "environment" as const, wide: true }, { name: "close", label: "Close order (nothing more is coming)", type: "checkbox" as const, wide: true }];
          const text = `Namaste ${sp.name}, purchase order PO-${String(p.po_no).padStart(3, "0")} from Sai Seva Sangh:\n` + L.map((l) => `• ${l.inventory_items.name}: ${l.qty} ${l.inventory_items.unit}`).join("\n") + "\nPlease confirm delivery date. Thank you 🙏";
          return [<Link key="p" className="mono" href={`/purchasing/${p.id}`}>PO-{String(p.po_no).padStart(3, "0")}</Link>, <span className="n" key="n">{sp.name}<small>{L.length} item{L.length > 1 ? "s" : ""}</small></span>, fmtDay(p.ordered_on), money(total),
            <Pill key="s" c={p.status === "received" ? "ok" : p.status === "cancelled" ? "out" : "low"} t={p.status === "sent" ? (L.some((l) => l.goods_receipt_lines.length) ? "Partly received" : "Awaiting delivery") : p.status === "received" ? "Received" : "Cancelled"} />,
            <div className="act" key="a">{p.status === "sent" && <><FormButton small primary label="Receive" title={`Receive PO-${String(p.po_no).padStart(3, "0")}`} sub="Enter what actually arrived. Stock and the expense are updated together." fields={recvFields} action={receivePo.bind(null, p.id)} submitLabel="Confirm receipt" />
              <LinkButton href={waShare(text)} label="WhatsApp" /><ActionButton label="Cancel" danger confirm={{ title: "Cancel this order?" }} action={cancelPo.bind(null, p.id)} /></>}</div>];
        })} empty="No purchase orders yet" />
      </Section>
    </View>
  );
}
