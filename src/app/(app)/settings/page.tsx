import { requireMe, BOSS } from "@/lib/auth";
import { sb } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { FormButton } from "@/components/FormModal";
import { Pill, Table, View, Section } from "@/components/ui";
import { opt } from "@/lib/constants";
import { MenuAccessForm } from "@/components/MenuAccessForm";
import { CONFIGURABLE_ROLES, configurableItems } from "@/lib/menu-access";
import { createUser, saveMenuAccess, saveSettings, setUserRole, updateProfile } from "./actions";

const ROLES = ["admin", "director", "kitchen", "frontdesk", "accountant", "donor", "volunteer"];

export default async function Settings() {
  const me = await requireMe();
  const s = await sb();
  const { data: c } = await s.from("settings").select("*").single();
  const canOrg = BOSS.includes(me.role);
  const { data: hiddenRows } = me.role === "admin" ? await s.from("menu_hidden").select("role,href") : { data: [] as { role: string; href: string }[] };
  let users: { id: string; full_name: string; role: string; active: boolean; email?: string }[] = [];
  if (me.role === "admin") {
    const { data: p } = await s.from("profiles").select("id,full_name,role,active").order("full_name");
    const { data: au } = await admin().auth.admin.listUsers({ perPage: 200 });
    const em = new Map((au?.users ?? []).map((u) => [u.id, u.email]));
    users = (p ?? []).map((x) => ({ ...x, email: em.get(x.id) }));
  }
  return (
    <View>
      <Section title="My account" actions={<FormButton primary label="Edit profile / change password" title="My account" fields={[{ name: "name", label: "Your name", required: true, def: me.name, wide: true }, { name: "password", label: "New password (optional, 10+ characters)", type: "text", wide: true }]} action={updateProfile} />}>
        <div className="card" style={{ padding: 16 }}><b>{me.name}</b> · <Pill t={me.role} /></div></Section>
      {canOrg && c && <Section title="Organisation" actions={<FormButton primary label="Edit" title="Organisation settings" fields={[
        { name: "org_name", label: "Organisation name", required: true, def: c.org_name, wide: true }, { name: "receipt_prefix", label: "Receipt prefix", required: true, def: c.receipt_prefix },
        { name: "razorpay_link", label: "Razorpay payment link", def: c.razorpay_link, wide: true }, { name: "reg_80g", label: "80G registration no.", def: c.reg_80g }, { name: "director_whatsapp", label: "Director WhatsApp", type: "tel", def: c.director_whatsapp },
        { name: "approval_limit", label: "Approval needed from (₹)", type: "number", min: 0, def: Number(c.approval_limit) }, { name: "people_per_day", label: "People fed per day", type: "number", min: 1, step: "1", def: c.people_per_day },
        { name: "tax_wording", label: "Tax wording on receipts", type: "textarea", def: c.tax_wording }]} action={saveSettings} />}>
        <Table head={["Setting", "Value"]} rows={[["Name", c.org_name], ["Receipt prefix", c.receipt_prefix], ["Razorpay link", c.razorpay_link || "—"], ["80G", c.reg_80g || "—"], ["Approval limit", `₹${Number(c.approval_limit).toLocaleString("en-IN")}`], ["People per day", String(c.people_per_day)]]} />
      </Section>}
      {me.role === "admin" && <Section title="Users & roles" actions={<FormButton primary label="+ Add user" title="Add user" sub="They sign in with this email and temporary password, then change it under My account." fields={[{ name: "name", label: "Full name", required: true, wide: true }, { name: "email", label: "Email", type: "email", required: true, wide: true }, { name: "role", label: "Role", type: "select", options: opt(ROLES), required: true, def: "frontdesk" }, { name: "password", label: "Temporary password", required: true }]} action={createUser} submitLabel="Create user" />}>
        <Table head={["User", "Role", "Status", ""]} rows={users.map((u) => [<span className="n" key="n">{u.full_name}<small>{u.email}</small></span>, u.role, <Pill key="s" c={u.active ? "ok" : "out"} t={u.active ? "Active" : "Disabled"} />,
          <FormButton key="e" small label="Change" title={`Edit ${u.full_name}`} fields={[{ name: "role", label: "Role", type: "select", options: opt(ROLES), required: true, def: u.role }, { name: "active", label: "Active", type: "select", options: [{ value: "true", label: "Active" }, { value: "false", label: "Disabled" }], required: true, def: String(u.active) }]} action={setUserRole.bind(null, u.id)} />])} />
      </Section>}
      {me.role === "admin" && <Section title="Menu access"><div className="card" style={{ padding: 16 }}>
        <p style={{ marginTop: 0 }}>Tick the menu items each role should see. Unticked items disappear from their sidebar and their pages are closed. Admin always sees everything, and a role can never be given more than its built-in access.</p>
        <MenuAccessForm roles={CONFIGURABLE_ROLES} items={configurableItems().map(({ href, label, roles }) => ({ href, label, roles }))} hidden={(hiddenRows ?? []).map((h: { role: string; href: string }) => `${h.role}|${h.href}`)} save={saveMenuAccess} />
      </div></Section>}
    </View>
  );
}
