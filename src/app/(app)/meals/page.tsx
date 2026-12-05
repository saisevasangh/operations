import { requireMe, KIT } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { ResourcePage } from "@/components/ResourcePage";
import { Seg, Table, View, Section, Kpis, Pill } from "@/components/ui";
import { FormButton } from "@/components/FormModal";
import { ActionButton } from "@/components/ActionButton";
import { loadOptions } from "@/lib/options";
import { addDays, todayIST } from "@/lib/dates";
import { WEEKDAYS } from "@/lib/constants";
import { RESOURCES } from "@/lib/resources";
import { saveResource, deleteResource } from "../resource-actions";
import { fmtDay } from "@/lib/dates";
import { opt, MEALS } from "@/lib/constants";
import { saveMenu, saveRecipe, deleteRecipe, saveFeedback, deleteFeedback } from "./actions";

const RATING = [["5", "5 · Excellent"], ["4", "4 · Good"], ["3", "3 · OK"], ["2", "2 · Poor"], ["1", "1 · Very poor"]].map(([value, label]) => ({ value, label }));
const feedbackFields = (day: string, meal?: string, who?: string) => [
  { name: "respondent", label: "Feedback from", type: "select" as const, required: true, def: who ?? "student", options: [{ value: "student", label: "Student" }, { value: "teacher", label: "Teacher" }] },
  { name: "rating", label: "Rating", type: "select" as const, required: true, def: "4", options: RATING },
  { name: "served_on", label: "Meal date", type: "date" as const, def: day, required: true },
  { name: "meal", label: "Meal", type: "select" as const, options: opt(MEALS), required: true, def: meal ?? "Lunch" },
  { name: "name", label: "Name (optional)", wide: true, maxLength: 80 }, { name: "comment", label: "Comment (optional)", type: "textarea" as const, maxLength: 500 },
];
const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
type Agg = { n: number; sum: number };
const avg = (a?: Agg) => (a && a.n ? <span title={`${a.n} response${a.n > 1 ? "s" : ""}`}><b>{(a.sum / a.n).toFixed(1)}</b> <span style={{ color: "var(--warn)" }}>{stars(a.sum / a.n)}</span> <small>({a.n})</small></span> : <span style={{ color: "var(--dim)" }}>—</span>);

export default async function Meals({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe(KIT, "/meals");
  const { tab = "Meal log" } = await searchParams;
  const s = await sb();
  const today = todayIST();
  const { data: ml } = await s.from("meal_logs").select("served,served_on").gte("served_on", addDays(today, -6));
  const week = (ml ?? []).reduce((a, m) => a + m.served, 0), td = (ml ?? []).filter((m) => m.served_on === today).reduce((a, m) => a + m.served, 0);
  let body;
  if (tab === "Meal log" || tab === "Feedback") {
    const since = addDays(today, -60);
    const [{ data: logs }, { data: fbs }] = await Promise.all([
      s.from("meal_logs").select("*").order("served_on", { ascending: false }).limit(200),
      s.from("meal_feedback").select("id,served_on,meal,respondent,rating,name,comment,created_at").gte("served_on", since).order("created_at", { ascending: false }).limit(500),
    ]);
    const agg = new Map<string, Agg>(), tot: Record<string, Agg> = { teacher: { n: 0, sum: 0 }, student: { n: 0, sum: 0 } };
    (fbs ?? []).forEach((f) => { const k = `${f.served_on}|${f.meal}|${f.respondent}`, a = agg.get(k) ?? { n: 0, sum: 0 }; a.n++; a.sum += f.rating; agg.set(k, a); tot[f.respondent].n++; tot[f.respondent].sum += f.rating; });
    const mealFields = RESOURCES.meals.fields;
    const fbBtn = <FormButton primary label="+ Add feedback" title="Meal feedback" sub="Record what a teacher or a student said about a meal." fields={feedbackFields(today)} action={saveFeedback} submitLabel="Save feedback" />;
    if (tab === "Meal log") {
      body = <>
        <div className="sh"><span style={{ color: "var(--dim)", fontSize: 13 }}>Teacher and student feedback · last 60 days</span>
          <div className="act">{fbBtn}<FormButton label="+ Log meals" title="Log meals served" fields={mealFields} action={saveResource.bind(null, "meals", null)} submitLabel="Add" /></div></div>
        <Table head={["Date", "Meal", "Served", "Teachers", "Students", "Note", ""]} rows={(logs ?? []).map((m) => [fmtDay(m.served_on), m.meal, String(m.served), avg(agg.get(`${m.served_on}|${m.meal}|teacher`)), avg(agg.get(`${m.served_on}|${m.meal}|student`)), m.note ?? "—",
          <div className="act" key="a"><FormButton small label="Feedback" title={`Feedback · ${m.meal} ${fmtDay(m.served_on)}`} fields={feedbackFields(m.served_on, m.meal)} action={saveFeedback} submitLabel="Save feedback" />
            <FormButton small label="Edit" title="Edit meal entry" fields={mealFields} initial={m} action={saveResource.bind(null, "meals", m.id)} />
            <ActionButton label="Delete" danger confirm={{ title: "Delete this entry?" }} action={deleteResource.bind(null, "meals", m.id, undefined)} /></div>])} empty="No meals logged yet" />
      </>;
    } else {
      body = <>
        <Kpis items={[["Teachers’ average", tot.teacher.n ? `${(tot.teacher.sum / tot.teacher.n).toFixed(1)} ★` : "—", `${tot.teacher.n} responses`], ["Students’ average", tot.student.n ? `${(tot.student.sum / tot.student.n).toFixed(1)} ★` : "—", `${tot.student.n} responses`]]} />
        <Section title="Recent feedback" actions={fbBtn}>
          <Table head={["Date", "Meal", "From", "Rating", "Comment", ""]} rows={(fbs ?? []).slice(0, 100).map((f) => [fmtDay(f.served_on), f.meal, <span className="n" key="n">{f.respondent === "teacher" ? "Teacher" : "Student"}{f.name && <small>{f.name}</small>}</span>,
            <span key="r" style={{ color: "var(--warn)" }}>{stars(f.rating)}</span>, f.comment ?? "—", <ActionButton key="d" label="Delete" danger confirm={{ title: "Delete this feedback?" }} action={deleteFeedback.bind(null, f.id)} />])} empty="No feedback yet. Add the first one after a meal." />
        </Section>
      </>;
    }
  }
  else {
    const [{ data: recipes }, { data: plan }, { data: cfg }, { data: items }, items_o] = await Promise.all([
      s.from("recipes").select("id,name,recipe_ingredients(item_id,qty_per_100,inventory_items(name,unit))").order("name"),
      s.from("menu_plan").select("weekday,recipe_id"), s.from("settings").select("people_per_day").single(),
      s.from("inventory_items").select("id,name,unit,qty"), loadOptions("items"),
    ]);
    const people = cfg?.people_per_day ?? 150;
    if (tab === "Recipes") {
      const fields = [{ name: "name", label: "Recipe name", required: true, wide: true }, ...Array.from({ length: 6 }, (_, i) => [
        { name: "i" + i, label: `Ingredient ${i + 1}`, type: "select" as const, options: items_o }, { name: "q" + i, label: "Qty per 100 people", type: "number" as const, min: 0 }]).flat()];
      body = <Section title="Recipes" actions={<FormButton primary label="+ New recipe" title="New recipe" sub="Quantities needed to cook for 100 people." fields={fields} action={saveRecipe} submitLabel="Add recipe" />}>
        <Table head={["Recipe", "Ingredients (per 100 people)", ""]} rows={(recipes ?? []).map((r) => [<span className="n" key="n">{r.name}</span>,
          (r.recipe_ingredients as unknown as { qty_per_100: number; inventory_items: { name: string; unit: string } }[]).map((x) => `${x.inventory_items.name} ${x.qty_per_100} ${x.inventory_items.unit}`).join(" · "),
          <ActionButton key="d" label="Delete" danger confirm={{ title: `Delete ${r.name}?` }} action={deleteRecipe.bind(null, r.id)} />])} empty="No recipes yet" />
      </Section>;
    } else {
      const pm = new Map((plan ?? []).map((p) => [p.weekday, p.recipe_id]));
      const rm = new Map((recipes ?? []).map((r) => [r.id, r]));
      const need = new Map<string, number>();
      for (let w = 1; w <= 7; w++) { const r = rm.get(pm.get(w) ?? ""); r?.recipe_ingredients && (r.recipe_ingredients as unknown as { item_id: string; qty_per_100: number }[]).forEach((x) => need.set(x.item_id, (need.get(x.item_id) ?? 0) + (Number(x.qty_per_100) * people) / 100)); }
      const stock = new Map((items ?? []).map((i) => [i.id, i]));
      const short = [...need].map(([id, n]) => ({ it: stock.get(id)!, n })).filter((x) => x.it && Number(x.it.qty) < x.n);
      const opts = (recipes ?? []).map((r) => ({ value: r.id, label: r.name }));
      body = <>
        <Section title={`Weekly menu · ${people} people/day`} actions={<FormButton primary label="Edit menu" title="Weekly menu" fields={WEEKDAYS.map((d, i) => ({ name: "d" + (i + 1), label: d, type: "select" as const, options: opts, def: pm.get(i + 1) ?? "" }))} action={saveMenu} />}>
          <Table head={["Day", "Menu"]} rows={WEEKDAYS.map((d, i) => [<b key="d">{d}</b>, rm.get(pm.get(i + 1) ?? "")?.name ?? "—"])} />
        </Section>
        <Section title="Can we cook this week?">
          {short.length ? <Table head={["Item", "Need", "Have", "Short by"]} rows={short.map((x) => [<span className="n" key="n">{x.it.name}</span>, `${x.n.toFixed(1)} ${x.it.unit}`, `${x.it.qty} ${x.it.unit}`, <Pill key="p" c="out" t={`${(x.n - Number(x.it.qty)).toFixed(1)} ${x.it.unit}`} />])} /> : <div className="card empty">Stock covers this week’s menu ✓ (people per day is set in Settings)</div>}
        </Section>
      </>;
    }
  }
  return <View><Kpis items={[["Served today", String(td)], ["Last 7 days", String(week)]]} /><Seg base="/meals" tabs={["Meal log", "Feedback", "Menu planner", "Recipes"]} current={tab} />{body}</View>;
}
