// The server runs in UTC; the organisation runs in India. Every "today" must be IST.
const TZ = "Asia/Kolkata";

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD for the given instant, in IST. */
export const istDate = (d: Date | number = new Date()) => ymd.format(d);
export const todayIST = () => istDate();

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return x.toISOString().slice(0, 10);
}
/** Midnight IST of a YYYY-MM-DD as a UTC Date. */
export const istStart = (day: string) => new Date(`${day}T00:00:00+05:30`);
export const istSlotDate = (day: string, hour: number) =>
  new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:30`);

export const fmtDay = (day: string | null | undefined) =>
  day ? new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }) : "—";
export const fmtLong = (day: string) =>
  new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
export const fmtTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ }) : "—";
export const fmtHour = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;

/** Indian financial year (April–March), e.g. 2026-27. */
export function fyOf(day: string): string {
  const [y, m] = day.split("-").map(Number);
  const s = m >= 4 ? y : y - 1;
  return `${s}-${String(s + 1).slice(2)}`;
}
export const fyRange = (fy: string) => {
  const s = Number(fy.slice(0, 4));
  return { from: `${s}-04-01`, to: `${s + 1}-03-31` };
};
/** Days from `from` to `to` (YYYY-MM-DD), may be negative. */
export const daysBetween = (from: string, to: string) =>
  Math.round((istStart(to).getTime() - istStart(from).getTime()) / 864e5);

/** Next occurrence (>= today) of a month-day anniversary: returns days until and years elapsed. */
export function nextAnniversary(day: string, today = todayIST()) {
  const [y0, m, d] = day.split("-").map(Number);
  const ty = Number(today.slice(0, 4));
  let next = `${ty}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (next < today) next = `${ty + 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return { days: daysBetween(today, next), years: Number(next.slice(0, 4)) - y0 };
}

export const istHourNow = () => Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: TZ }));
