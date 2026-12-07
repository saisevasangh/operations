import { ALL, BOSS, BUY, DON, FIN, FRONT, GIVE, KIT, PEOPLE, type Role } from "./auth-roles";

export type NavItem = { href: string; label: string; short: string; icon: string; roles: Role[]; group: string };

export const NAV: NavItem[] = [
  { href: "/", label: "Home", short: "Home", icon: "🏠", roles: ALL, group: "Overview" },
  { href: "/stock", label: "Stock", short: "Stock", icon: "📦", roles: KIT, group: "Kitchen" },
  { href: "/meals", label: "Meals & menu", short: "Meals", icon: "🍲", roles: KIT, group: "Kitchen" },
  { href: "/visitors", label: "Visitors", short: "Visitors", icon: "🪪", roles: FRONT, group: "Front desk" },
  { href: "/bookings", label: "Donor bookings", short: "Bookings", icon: "🗓️", roles: DON, group: "Giving" },
  { href: "/donations", label: "Donations & donors", short: "Donations", icon: "💝", roles: GIVE, group: "Giving" },
  { href: "/people", label: "Beneficiaries & volunteers", short: "People", icon: "🤝", roles: PEOPLE, group: "Community" },
  { href: "/care", label: "Care records", short: "Care", icon: "🩺", roles: BOSS, group: "Community" },
  { href: "/expenses", label: "Expenses & funds", short: "Expenses", icon: "💰", roles: FIN, group: "Finance" },
  { href: "/purchasing", label: "Purchasing", short: "Purchasing", icon: "🛒", roles: BUY, group: "Finance" },
  { href: "/operations", label: "Hygiene & equipment", short: "Hygiene", icon: "🧽", roles: KIT, group: "Operations" },
  { href: "/staff", label: "Staff", short: "Staff", icon: "👥", roles: BOSS, group: "Operations" },
  { href: "/compliance", label: "Compliance", short: "Compliance", icon: "📅", roles: FIN, group: "Admin" },
  { href: "/outreach", label: "Outreach", short: "Outreach", icon: "📣", roles: BOSS, group: "Admin" },
  { href: "/reports", label: "Reports & audit", short: "Reports", icon: "📑", roles: FIN, group: "Admin" },
  { href: "/settings", label: "Settings", short: "Settings", icon: "⚙️", roles: ALL, group: "Admin" },
];
export const navFor = (role: Role, hidden?: Set<string>) => NAV.filter((n) => n.roles.includes(role) && !hidden?.has(n.href));
