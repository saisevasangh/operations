"use server";
import { z } from "zod";
import { run, must, fd, num } from "@/lib/action";
import { BOSS, type Role } from "@/lib/auth-roles";
import { admin } from "@/lib/supabase/admin";
import { CONFIGURABLE_ROLES, configurableItems } from "@/lib/menu-access";

const cfg = z.object({ org_name: z.string().min(2).max(100), razorpay_link: z.union([z.literal(""), z.string().url("Enter the full link, starting with https://").refine((u) => u.startsWith("https://"), "Link must start with https://")]).optional(), reg_80g: z.string().max(100).optional(),
  tax_wording: z.string().max(400).optional(), director_whatsapp: z.string().max(20).optional(), approval_limit: num(0), people_per_day: num(1).refine(Number.isInteger, "Whole number"), receipt_prefix: z.string().regex(/^[A-Z0-9]{2,6}$/, "2–6 capital letters/digits") });
export async function saveSettings(form: FormData) {
  return run(BOSS, async ({ s }) => {
    const v = cfg.parse(fd(form));
    must(await s.from("settings").update({ ...v, razorpay_link: v.razorpay_link ?? "", reg_80g: v.reg_80g ?? "", tax_wording: v.tax_wording ?? "", director_whatsapp: v.director_whatsapp ?? "" }).eq("id", 1));
    return { msg: "Settings saved" };
  });
}

export async function updateProfile(form: FormData) {
  return run(null, async ({ s }) => {
    const name = z.string().trim().min(2, "Enter your name").max(80).parse(form.get("name"));
    must(await s.rpc("update_my_name", { p_name: name }));
    const pw = String(form.get("password") ?? "");
    if (pw) {
      if (pw.length < 10) throw new z.ZodError([{ code: "custom", message: "Password must be at least 10 characters", path: ["password"] }]);
      const { error } = await s.auth.updateUser({ password: pw });
      if (error) throw error;
    }
    return { msg: pw ? "Profile and password updated" : "Profile updated" };
  });
}

const nu = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), name: z.string().min(2).max(80), role: z.enum(["admin", "director", "kitchen", "frontdesk", "accountant"]), password: z.string().min(10, "Temporary password: at least 10 characters") });
export async function createUser(form: FormData) {
  return run(["admin"], async () => {
    const v = nu.parse(fd(form));
    const a = admin();
    const { data, error } = await a.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { full_name: v.name } });
    if (error) throw new z.ZodError([{ code: "custom", message: error.message, path: ["email"] }]);
    must(await a.from("profiles").update({ role: v.role as Role, full_name: v.name }).eq("id", data.user.id));
    return { msg: `${v.name} can now sign in. Ask them to change the password.` };
  });
}
export async function setUserRole(id: string, form: FormData) {
  return run(["admin"], async ({ s }) => {
    const role = z.enum(["admin", "director", "kitchen", "frontdesk", "accountant"]).parse(form.get("role"));
    must(await s.rpc("set_user_role", { p_user: id, p_role: role, p_active: form.get("active") !== "false" }));
    return { msg: "User updated" };
  });
}

/** Admin picks which menu items each role may see. Only combinations a role is already allowed to use are stored. */
export async function saveMenuAccess(hidden: { role: string; href: string }[]) {
  return run(["admin"], async ({ s }) => {
    const items = new Map(configurableItems().map((n) => [n.href, n]));
    const clean = hidden.filter((h) => CONFIGURABLE_ROLES.includes(h.role as Role) && items.get(h.href)?.roles.includes(h.role as Role));
    must(await s.rpc("save_menu_access", { hidden: clean }));
    return { msg: "Menu access saved" };
  });
}
