/** Turn database / RLS errors into messages a kitchen volunteer can act on. */
const MAP: Record<string, string> = {
  insufficient_stock: "Not enough stock for that.",
  fund_exceeded: "That is more than is left from the chosen donation.",
  fund_invalid: "Choose a cash donation that has not been voided.",
  fund_in_use: "Expenses are already linked to this donation, so it cannot be voided.",
  slot_in_past: "That time has already passed.",
  over_received: "That is more than was ordered. Edit the order or receive a smaller amount.",
  po_not_open: "This order is already closed.",
  nothing_received: "Enter what actually arrived.",
  amount_invalid: "Enter an amount greater than zero.",
  date_in_future: "The date cannot be in the future.",
  name_required: "Enter a name.",
  reason_required: "Please give a short reason.",
  cannot_demote_self: "You cannot remove your own admin access.",
  next_service_required: "Set the next service date.",
  forbidden: "Your role is not allowed to do that.",
  qty_invalid: "Enter a quantity greater than zero.",
};

export function friendly(err: unknown): string {
  const e = err as { message?: string; code?: string; details?: string } | undefined;
  const msg = e?.message ?? String(err);
  const key = msg.split(":")[0].trim();
  if (MAP[key]) return MAP[key] + (msg.includes(":") && key === "fund_exceeded" ? " (" + msg.split(":")[1].trim() + ")" : "");
  if (/invalid input value for enum app_role/i.test(msg)) return "That role is not set up in your database yet. In Supabase, run the role migration files (008 for donor, 010 for volunteer, then 009 and 011), each on its own, then try again.";
  if (e?.code === "42501" || /row-level security|permission denied/i.test(msg)) return "Your role is not allowed to do that.";
  if (e?.code === "23505") {
    if (/donor_bookings_slot_uq/.test(msg)) return "That slot has just been booked. Please pick another time.";
    if (/donors_phone_uq/.test(msg)) return "A donor with this phone number already exists.";
    if (/inventory_items_name_uq/.test(msg)) return "An item with this name already exists.";
    return "That already exists.";
  }
  if (e?.code === "23503") return "This record is linked to other records and cannot be removed.";
  if (e?.code === "23514") return "One of the values is out of range. Please check and try again.";
  console.error("[unhandled db error]", err);
  return "Something went wrong. Please try again.";
}
