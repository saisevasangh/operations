"use server";
import { z } from "zod";
import { run, must, fd } from "@/lib/action";
import { KIT } from "@/lib/auth-roles";

export async function saveMenu(form: FormData) {
  return run(KIT, async ({ s }) => {
    const rows = [1, 2, 3, 4, 5, 6, 7].map((w) => ({ weekday: w, recipe_id: (form.get("d" + w) as string) || null }));
    must(await s.from("menu_plan").upsert(rows, { onConflict: "weekday" }));
    return { msg: "Weekly menu saved" };
  });
}

const recipe = z.object({ name: z.string().min(2, "Give the recipe a name").max(80) });
export async function saveRecipe(form: FormData) {
  return run(KIT, async ({ s }) => {
    const v = recipe.parse(fd(form));
    const ing: { item_id: string; qty_per_100: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const item = form.get("i" + i) as string, q = Number(form.get("q" + i));
      if (item && q > 0) ing.push({ item_id: item, qty_per_100: q });
    }
    if (!ing.length) throw new Error("amount_invalid");
    const r = must(await s.from("recipes").insert({ name: v.name }).select("id").single()) as unknown as { id: string };
    must(await s.from("recipe_ingredients").insert(ing.map((x) => ({ ...x, recipe_id: r.id }))));
    return { msg: "Recipe added" };
  });
}

export async function deleteRecipe(id: string) {
  return run(KIT, async ({ s }) => { must(await s.from("recipes").delete().eq("id", id)); return { msg: "Recipe removed" }; });
}

const fb = z.object({
  served_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date"), meal: z.enum(["Breakfast", "Lunch", "Dinner"]),
  respondent: z.enum(["teacher", "student"], { message: "Choose teacher or student" }), rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
  name: z.string().max(80).optional(), comment: z.string().max(500).optional(),
});
export async function saveFeedback(form: FormData) {
  return run(KIT, async ({ s }) => {
    const v = fb.parse(fd(form));
    must(await s.from("meal_feedback").insert({ ...v, name: v.name ?? null, comment: v.comment ?? null }));
    return { msg: "Feedback recorded. Thank you" };
  });
}
export async function deleteFeedback(id: string) {
  return run(KIT, async ({ s }) => { must(await s.from("meal_feedback").delete().eq("id", id)); return { msg: "Feedback removed" }; });
}
