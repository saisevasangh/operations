export const money = (n: number | string | null | undefined) =>
  "₹" + Math.round(Number(n ?? 0)).toLocaleString("en-IN");
export const money2 = (n: number | string) =>
  "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
export const normPhone = (s: string | null | undefined) => {
  const d = digits(s);
  return d.length >= 10 ? d.slice(-10) : d;
};
/** wa.me deep link (opens WhatsApp with a ready message). Returns null if the number is unusable. */
export function waLink(phone: string | null | undefined, text: string): string | null {
  const d = digits(phone);
  if (d.length < 8) return null;
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(text)}`;
}
export const waShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const UPI_RE = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;
export const upiLink = (upi: string, name: string, amount?: number, note?: string) =>
  `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&cu=INR` +
  (amount ? `&am=${amount}` : "") + (note ? `&tn=${encodeURIComponent(note)}` : "");
