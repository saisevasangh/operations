export type Role = "admin" | "director" | "kitchen" | "frontdesk" | "accountant" | "donor" | "volunteer";
export const BOSS: Role[] = ["admin", "director"];
export const FIN: Role[] = ["admin", "director", "accountant"];
export const KIT: Role[] = ["admin", "director", "kitchen"];
/** Visitor management only (visitors, check-in/out, passes, gate QR). */
export const FRONT: Role[] = ["admin", "director", "frontdesk"];
/** Volunteer desk: the People page (beneficiaries, volunteers, shifts, attendance, certificates). */
export const PEOPLE: Role[] = ["admin", "director", "volunteer"];
/** Donor desk: donor bookings. */
export const DON: Role[] = ["admin", "director", "donor"];
/** Donations & donors (receipts, sponsors): finance plus the donor desk. */
export const GIVE: Role[] = ["admin", "director", "accountant", "donor"];
export const BUY: Role[] = ["admin", "director", "kitchen", "accountant"];
export const ALL: Role[] = ["admin", "director", "kitchen", "frontdesk", "accountant", "donor", "volunteer"];
