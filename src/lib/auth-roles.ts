export type Role = "admin" | "director" | "kitchen" | "frontdesk" | "accountant";
export const BOSS: Role[] = ["admin", "director"];
export const FIN: Role[] = ["admin", "director", "accountant"];
export const KIT: Role[] = ["admin", "director", "kitchen"];
export const FRONT: Role[] = ["admin", "director", "frontdesk"];
export const BUY: Role[] = ["admin", "director", "kitchen", "accountant"];
export const ALL: Role[] = ["admin", "director", "kitchen", "frontdesk", "accountant"];
