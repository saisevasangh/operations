import { requireMe, FIN, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { FormButton } from "@/components/FormModal";
import { ActionButton } from "@/components/ActionButton";
import { Seg, Table, Pill, View, Section, Kpis } from "@/components/ui";
import { RESOURCES } from "@/lib/resources";
import { withOptions } from "@/lib/options";
import { fmtDay, fyOf, fyRange, todayIST } from "@/lib/dates";
import { money } from "@/lib/format";
import { saveResource, deleteResource } from "../resource-actions";
import { approveExpense } from "./actions";

export default async function Expenses({ searchParams }: { searchParams: Promise<{ tab?: string; p?: string }> }) {
  const me = await requireMe(FIN, "/expenses");
  const sp = await searchParams, tab = sp.tab ?? "Expenses", per = sp.p ?? "This month";
  const s = await sb(), today = todayIST();
  const from = per === "This month" ? today.slice(0, 7) + "-01" : per === "This year" ? fyRange(fyOf(today)).from : "2000-01-01";
  const [{ data: ex }, { data: gifts }, { data: cfg }] = await Promise.all([
    s.from("expenses").select("*, f:donations!expenses_fund_donation_id_fkey(receipt_no)").is("deleted_at", null).gte("spent_on", from).order("spent_on", { ascending: false }).limit(500),
    s.from("donations").select("amount,kind").is("voided_at", null).neq("kind", "in_kind").gte("received_on", from),
    s.from("settings").select("approval_limit").single(),
  ]);
  const limit = Number(cfg?.approval_limit ?? 0), rows = ex ?? [];
  const needs = (x: { amount: number | string; approved_amount: number | string | null }) => limit > 0 && Number(x.amount) >= limit && Number(x.approved_amount) !== Number(x.amount);
  const spent = rows.reduce((a, x) => a + Number(x.amount), 0), got = (gifts ?? []).reduce((a, x) => a + Number(x.amount), 0), pending = rows.filter(needs);
  let body;
  if (tab === "Approvals") {
    body = <Table head={["Date", "Expense", "Paid to", "Amount", ""]} rows={pending.map((x) => [fmtDay(x.spent_on), <span className="n" key="n">{x.category}<small>{x.description}</small></span>, x.vendor, money(x.amount),
      BOSS.includes(me.role) ? <ActionButton key="a" label="Approve" primary action={approveExpense.bind(null, x.id)} /> : <Pill key="p" c="low" t="Awaiting director" />])} empty={`Nothing waiting. Expenses of ${money(limit)} or more need approval.`} />;
  } else if (tab === "Budget") {
    const { data: b } = await s.from("budget_lines").select("category,monthly_amount");
    const m = today.slice(0, 7) + "-01", used = new Map<string, number>();
    const { data: ms } = await s.from("expenses").select("category,amount").is("deleted_at", null).gte("spent_on", m);
    (ms ?? []).forEach((x) => used.set(x.category, (used.get(x.category) ?? 0) + Number(x.amount)));
    body = <>
      <Table head={["Category", "Budget", "Spent this month", "Left"]} rows={(b ?? []).map((x) => { const u = used.get(x.category) ?? 0, pct = Number(x.monthly_amount) ? u / Number(x.monthly_amount) : 0;
        return [<span className="n" key="n">{x.category}</span>, money(x.monthly_amount), <>{money(u)}<div className="bar" style={{ marginTop: 4 }}><i className={pct > 1 ? "out" : pct > .85 ? "low" : ""} style={{ width: `${Math.min(100, pct * 100)}%` }} /></div></>, <Pill key="p" c={pct > 1 ? "out" : pct > .85 ? "low" : "ok"} t={money(Number(x.monthly_amount) - u)} />]; })} empty="No budget set yet" />
      <Section title="Set budgets"><ResourcePage rkey="budget" role={me.role} /></Section></>;
  } else {
    const fields = await withOptions(RESOURCES.expenses);
    body = <>
      <div className="sh"><Seg base="/expenses" param="p" tabs={["This month", "This year", "All time"]} current={per} />
        <FormButton primary label="+ Add expense" title="Add expense" fields={fields} action={saveResource.bind(null, "expenses", null)} submitLabel="Add" /></div>
      <Table head={["Date", "Expense", "Paid to", "Amount", ""]} rows={rows.map((x) => [fmtDay(x.spent_on), <span className="n" key="n">{x.category}<small>{x.description}{x.f?.receipt_no ? ` · from ${x.f.receipt_no}` : ""}</small></span>, x.vendor,
        <span key="a">{money(x.amount)}{needs(x) && <Pill c="low" t="Needs approval" />}</span>,
        <div className="act" key="x"><FormButton small label="Edit" title="Edit expense" fields={fields} initial={x} action={saveResource.bind(null, "expenses", x.id)} />
          <ActionButton label="Delete" danger confirm={{ title: "Delete this expense?", body: "It is hidden from totals; the audit trail keeps it." }} action={deleteResource.bind(null, "expenses", x.id, "deleted from UI")} /></div>])} empty="No expenses in this period" />
    </>;
  }
  return <View><Kpis items={[["Received", money(got), per], ["Spent", money(spent)], ["Balance", money(got - spent)], ["Awaiting approval", String(pending.length)]]} /><Seg base="/expenses" tabs={["Expenses", "Approvals", "Budget"]} current={tab} />{body}</View>;
}
