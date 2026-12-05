import Link from "next/link";
import { requireMe } from "@/lib/auth";
import { getHidden } from "@/lib/menu-access";
import { getDashboard } from "@/lib/dashboard";
import { fmtLong, todayIST, fmtTime } from "@/lib/dates";
import { Empty, Kpis, Row, Pill, View, Section } from "@/components/ui";
import { waLink } from "@/lib/format";

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireMe();
  const { denied } = await searchParams;
  const d = await getDashboard(me.role);
  const hidden = await getHidden(me.role);
  const attention = d.attention.filter((a) => !hidden.has(a.href.split("?")[0]));
  return (
    <View>
      <div className="hero"><div><b>Namaste {me.name.split(" ")[0]} 🙏</b><br /><span>{fmtLong(todayIST())}</span></div><span>Serving with love · kitchen, visitors &amp; donors in one place</span></div>
      {denied && <div className="hero" style={{ borderLeftColor: "var(--bad)" }}><b>That page is not available for your role.</b></div>}
      {d.kpis.length > 0 && <Kpis items={d.kpis.map(([a, b, c]) => [a, b, c])} />}
      <div className="cols">
        <Section title="Needs attention">
          <div className="card">{attention.length ? attention.slice(0, 12).map((a, i) => <Row key={i} main={<Link href={a.href} style={{ color: "inherit", textDecoration: "none" }}>{a.t}</Link>} sub={a.sub} right={<Pill c={a.tone} t={a.tone === "out" ? "Urgent" : "Soon"} />} />) : <Empty>All clear ✓</Empty>}</div>
        </Section>
        <Section title="Today’s agenda">
          <div className="card">{d.agenda.length ? d.agenda.map((a, i) => <Row key={i} main={a.t} sub={a.sub} />) : <Empty>Nothing scheduled today</Empty>}</div>
        </Section>
      </div>
      {(d.celebrations.length > 0) && (
        <Section title="Celebrations · next 14 days">
          <div className="card">{d.celebrations.map((c, i) => {
            const link = waLink(c.phone, `Namaste ${c.who} 🙏 Warm wishes from Sai Seva Sangh!`);
            return <Row key={i} main={c.who} sub={`${c.what} · ${c.days === 0 ? "today" : c.days === 1 ? "tomorrow" : `in ${c.days} days`}`} right={link ? <a className="btn s p" href={link} target="_blank" rel="noopener noreferrer">Wish on WhatsApp</a> : undefined} />;
          })}</div>
        </Section>
      )}
      {d.activity.length > 0 && (
        <Section title="Recent activity"><div className="card">{d.activity.map((a, i) => <Row key={i} main={`${a.who} ${a.msg}`} sub={fmtTime(a.at)} />)}</div></Section>
      )}
    </View>
  );
}
