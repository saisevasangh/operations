export const CATS = ["Grains", "Pulses", "Oils", "Vegetables", "Dairy", "Spices", "Fuel"];
export const UNITS = ["kg", "L", "pcs"];
export const PURPOSES = ["Meeting", "Volunteering", "Delivery", "Donor visit", "Inspection / audit", "Beneficiary family", "Other"];
export const DONATION_TYPES = ["Meal sponsorship", "Groceries & supplies", "Cash / cheque", "Clothes & essentials", "Volunteering day", "Other"];
export const SLOTS = [9, 10, 11, 12, 14, 15, 16, 17];
export const ECATS = ["Food & groceries", "Gas & fuel", "Salaries", "Rent & utilities", "Repairs & maintenance", "Transport", "Medical", "Education", "Other"];
export const MEALS = ["Breakfast", "Lunch", "Dinner"];
export const PAY_MODES = [["cash", "Cash"], ["upi", "UPI"], ["bank", "Bank transfer"], ["cheque", "Cheque"]] as const;
export const DONATION_KINDS = [["cash", "Cash"], ["cheque", "Cheque"], ["upi", "Online (Razorpay / UPI)"], ["bank_transfer", "Bank transfer"], ["in_kind", "Items (in-kind)"]] as const;
export const DONOR_KINDS = [["individual", "Individual"], ["company_csr", "Company (CSR)"], ["foreign_fcra", "Foreign (FCRA)"]] as const;
export const kindLabel = (k: string) => (DONATION_KINDS.find((x) => x[0] === k) ?? [k, k])[1];
export const donorKindLabel = (k: string) => (DONOR_KINDS.find((x) => x[0] === k) ?? [k, k])[1];
export const SHIFT_SLOTS = ["Morning (7–11)", "Afternoon (12–4)", "Evening (4–8)"];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const HYGIENE = [
  "Kitchen floor & platforms cleaned", "Utensils washed & sanitised", "Hand-wash done; gloves & hair nets used",
  "Gas stoves & pipes checked", "Fridge temperature checked", "Drinking water tank / filter checked",
  "Vegetables & grains washed", "Stored food labelled & covered", "Dustbins emptied & covered", "No pests found",
];
export const opt = (a: readonly string[]) => a.map((x) => ({ value: x, label: x }));
export const optp = (a: readonly (readonly [string, string])[]) => a.map(([value, label]) => ({ value, label }));
