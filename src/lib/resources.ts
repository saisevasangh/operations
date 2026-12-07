// Pure data: shared by server (validation, queries) and client (forms, tables). No server imports here.
import type { FieldDef } from "@/components/FormModal";
import { ALL, BOSS, BUY, FIN, FRONT, GIVE, KIT, PEOPLE, type Role } from "./auth-roles";
import { CATS, ECATS, MEALS, PAY_MODES, UNITS, opt, optp } from "./constants";

export type Col = { key: string; label: string; fmt?: "text" | "money" | "date" | "bool" | "num" | "pill"; sub?: string; strong?: boolean };
export type OptionSource = "beneficiaries" | "funds" | "suppliers" | "items";
export type Resource = {
  key: string; table: string; singular: string; select: string; order: [string, boolean];
  fields: FieldDef[]; cols: Col[]; write: Role[]; deleteMode?: "direct" | "rpc:delete_expense" | "archive";
  optionFrom?: Record<string, OptionSource>; archiveFilter?: boolean; searchable?: boolean;
};

const phone = (f = "phone"): FieldDef => ({ name: f, label: "Phone", type: "tel" });

export const RESOURCES: Record<string, Resource> = {
  items: {
    key: "items", table: "inventory_items", singular: "item", select: "*", order: ["name", true], write: KIT, deleteMode: "archive", archiveFilter: true,
    fields: [
      { name: "name", label: "Name", required: true, wide: true },
      { name: "category", label: "Category", type: "select", options: opt(CATS), required: true, def: "Grains" },
      { name: "unit", label: "Unit", type: "select", options: opt(UNITS), required: true, def: "kg" },
      { name: "opening", label: "Opening stock", type: "number", min: 0, createOnly: true, virtual: true },
      { name: "reorder_at", label: "Reorder at", type: "number", min: 0, def: 0 },
      { name: "expiry", label: "Expiry (optional)", type: "date" },
      { name: "price", label: "Price per unit (₹)", type: "number", min: 0, def: 0 },
    ],
    cols: [],
  },
  suppliers: {
    key: "suppliers", table: "suppliers", singular: "supplier", select: "*", order: ["name", true], write: BUY, deleteMode: "archive", archiveFilter: true,
    fields: [{ name: "name", label: "Name", required: true, wide: true }, phone(), { name: "supplies", label: "Supplies" }],
    cols: [{ key: "name", label: "Supplier", strong: true }, { key: "phone", label: "Phone" }, { key: "supplies", label: "Supplies" }],
  },
  equipment: {
    key: "equipment", table: "equipment", singular: "equipment", select: "*", order: ["next_service", true], write: KIT, deleteMode: "archive", archiveFilter: true,
    fields: [
      { name: "name", label: "Name", required: true, wide: true },
      { name: "kind", label: "Type", type: "select", options: opt(["Kitchen", "Vehicle", "Other"]), required: true },
      { name: "last_service", label: "Last service", type: "date" },
      { name: "next_service", label: "Next service due", type: "date", required: true },
    ],
    cols: [{ key: "name", label: "Equipment", strong: true }, { key: "kind", label: "Type" }, { key: "last_service", label: "Last service", fmt: "date" }, { key: "next_service", label: "Next due", fmt: "date" }],
  },
  beneficiaries: {
    key: "beneficiaries", table: "beneficiaries", singular: "beneficiary", select: "*", order: ["name", true], write: PEOPLE, deleteMode: "archive", archiveFilter: true,
    fields: [
      { name: "name", label: "Name", required: true, wide: true },
      { name: "age", label: "Age", type: "number", min: 0, max: 120, step: "1" },
      { name: "category", label: "Category", type: "select", options: opt(["Child", "Elderly", "Family", "Differently-abled", "Other"]), required: true },
      { name: "area", label: "Area" }, phone(),
      { name: "meals_per_day", label: "Meals per day", type: "number", min: 0, max: 6, step: "1", def: 1 },
      { name: "dob", label: "Date of birth", type: "date" },
      { name: "since", label: "With us since", type: "date" },
    ],
    cols: [{ key: "name", label: "Name", strong: true, sub: "area" }, { key: "category", label: "Category" }, { key: "age", label: "Age", fmt: "num" }, { key: "meals_per_day", label: "Meals/day", fmt: "num" }, { key: "phone", label: "Phone" }],
  },
  volunteers: {
    key: "volunteers", table: "volunteers", singular: "volunteer", select: "*", order: ["name", true], write: PEOPLE, deleteMode: "archive", archiveFilter: true,
    fields: [{ name: "name", label: "Name", required: true, wide: true }, phone(), { name: "skill", label: "Skill / role" }],
    cols: [{ key: "name", label: "Volunteer", strong: true }, { key: "phone", label: "Phone" }, { key: "skill", label: "Skill" }],
  },
  staff: {
    key: "staff", table: "staff", singular: "staff member", select: "*", order: ["name", true], write: BOSS, deleteMode: "archive", archiveFilter: true,
    fields: [
      { name: "name", label: "Name", required: true, wide: true }, { name: "role", label: "Role" }, phone(),
      { name: "salary", label: "Monthly salary (₹)", type: "number", min: 0, def: 0 },
      { name: "id_check", label: "ID check", type: "select", options: opt(["Pending", "Verified"]), required: true },
    ],
    cols: [{ key: "name", label: "Name", strong: true, sub: "role" }, { key: "phone", label: "Phone" }, { key: "salary", label: "Salary", fmt: "money" }, { key: "id_check", label: "ID check", fmt: "pill" }],
  },
  care: {
    key: "care", table: "care_notes", singular: "care note", select: "*, b:beneficiaries(name)", order: ["created_at", false], write: BOSS, deleteMode: "direct", optionFrom: { beneficiary_id: "beneficiaries" },
    fields: [
      { name: "beneficiary_id", label: "Beneficiary", type: "select", required: true, wide: true },
      { name: "kind", label: "Type", type: "select", options: opt(["Medicine", "Health", "Diet", "School"]), required: true },
      { name: "detail", label: "Details", type: "textarea", required: true },
      { name: "med_time", label: "Medicine time", type: "time" },
      { name: "next_followup", label: "Next follow-up", type: "date" },
    ],
    cols: [{ key: "b.name", label: "Beneficiary", strong: true }, { key: "kind", label: "Type" }, { key: "detail", label: "Details" }, { key: "med_time", label: "Time" }, { key: "next_followup", label: "Follow-up", fmt: "date" }],
  },
  deadlines: {
    key: "deadlines", table: "compliance_deadlines", singular: "deadline", select: "*", order: ["due_on", true], write: FIN, deleteMode: "direct",
    fields: [
      { name: "name", label: "What is due", required: true, wide: true }, { name: "due_on", label: "Due date", type: "date" },
      { name: "owner", label: "Responsible" }, { name: "status", label: "Status", type: "select", options: opt(["Pending", "Done"]), required: true },
      { name: "note", label: "Note", wide: true },
    ],
    cols: [{ key: "name", label: "What", strong: true, sub: "note" }, { key: "due_on", label: "Due", fmt: "date" }, { key: "owner", label: "Responsible" }, { key: "status", label: "Status", fmt: "pill" }],
  },
  documents: {
    key: "documents", table: "documents", singular: "document", select: "*", order: ["name", true], write: FIN, deleteMode: "direct",
    fields: [{ name: "name", label: "Document", required: true, wide: true }, { name: "number", label: "Number" }, { name: "valid_until", label: "Valid until", type: "date" }, { name: "location", label: "Where it is kept (or link)", wide: true }],
    cols: [{ key: "name", label: "Document", strong: true }, { key: "number", label: "Number" }, { key: "valid_until", label: "Valid until", fmt: "date" }, { key: "location", label: "Kept at" }],
  },
  campaigns: {
    key: "campaigns", table: "campaigns", singular: "campaign", select: "*", order: ["ends_on", true], write: BOSS, deleteMode: "direct",
    fields: [{ name: "name", label: "Campaign", required: true, wide: true }, { name: "target", label: "Target (₹)", type: "number", min: 0, def: 0 }, { name: "raised", label: "Raised so far (₹)", type: "number", min: 0, def: 0 }, { name: "ends_on", label: "Ends on", type: "date" }],
    cols: [{ key: "name", label: "Campaign", strong: true }, { key: "raised", label: "Raised", fmt: "money" }, { key: "target", label: "Target", fmt: "money" }, { key: "ends_on", label: "Ends", fmt: "date" }],
  },
  budget: {
    key: "budget", table: "budget_lines", singular: "budget line", select: "*", order: ["category", true], write: FIN, deleteMode: "direct",
    fields: [{ name: "category", label: "Category", type: "select", options: opt(ECATS), required: true }, { name: "monthly_amount", label: "Monthly budget (₹)", type: "number", min: 0, required: true }],
    cols: [{ key: "category", label: "Category", strong: true }, { key: "monthly_amount", label: "Monthly budget", fmt: "money" }],
  },
  meals: {
    key: "meals", table: "meal_logs", singular: "meal entry", select: "*", order: ["served_on", false], write: KIT, deleteMode: "direct",
    fields: [{ name: "meal", label: "Meal", type: "select", options: opt(MEALS), required: true, def: "Lunch" }, { name: "served", label: "Meals served", type: "number", min: 1, step: "1", required: true }, { name: "served_on", label: "Date", type: "date" }, { name: "note", label: "Note", wide: true }],
    cols: [{ key: "served_on", label: "Date", fmt: "date" }, { key: "meal", label: "Meal" }, { key: "served", label: "Served", fmt: "num" }, { key: "note", label: "Note" }],
  },
  expenses: {
    key: "expenses", table: "expenses", singular: "expense", select: "*, f:donations!expenses_fund_donation_id_fkey(receipt_no)", order: ["spent_on", false], write: FIN, deleteMode: "rpc:delete_expense", optionFrom: { fund_donation_id: "funds" },
    fields: [
      { name: "spent_on", label: "Date", type: "date" },
      { name: "category", label: "Category", type: "select", options: opt(ECATS), required: true },
      { name: "amount", label: "Amount (₹)", type: "number", min: 0.01, required: true },
      { name: "vendor", label: "Paid to", required: true },
      { name: "pay_mode", label: "Paid by", type: "select", options: optp(PAY_MODES) },
      { name: "fund_donation_id", label: "Paid from", type: "select", wide: true },
      { name: "description", label: "Details", wide: true },
    ],
    cols: [{ key: "spent_on", label: "Date", fmt: "date" }, { key: "category", label: "Category", strong: true, sub: "description" }, { key: "vendor", label: "Paid to" }, { key: "amount", label: "Amount", fmt: "money" }, { key: "f.receipt_no", label: "From donation" }],
  },
};

export const ROLES_ALL = ALL;
export const ROLES_BUY = BUY;
export const ROLES_FRONT = FRONT;

RESOURCES.donors = {
  key: "donors", table: "donors", singular: "donor", select: "*", order: ["name", true], write: GIVE,
  fields: [
    { name: "name", label: "Name", required: true, wide: true }, phone(),
    { name: "kind", label: "Donor type", type: "select", options: optp([["individual", "Individual"], ["company_csr", "Company (CSR)"], ["foreign_fcra", "Foreign (FCRA)"]]), required: true },
    { name: "pan", label: "PAN (ABCDE1234F)", maxLength: 10 }, { name: "birthday", label: "Birthday", type: "date" },
    { name: "address", label: "Address", wide: true },
  ],
  cols: [],
};
