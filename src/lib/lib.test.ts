import { describe, expect, it } from "vitest";
import { addDays, daysBetween, fyOf, fyRange, istDate, nextAnniversary } from "./dates";
import { friendly } from "./errors";
import { navFor } from "./nav";
import { checkNewPassword } from "./password";
import { normPhone, waLink, PAN_RE } from "./format";
import { rupeesInWords } from "./words";

describe("dates (IST, not server time)", () => {
  it("uses the Indian financial year", () => {
    expect(fyOf("2026-03-31")).toBe("2025-26");
    expect(fyOf("2026-04-01")).toBe("2026-27");
    expect(fyRange("2026-27")).toEqual({ from: "2026-04-01", to: "2027-03-31" });
  });
  it("treats 23:30 UTC as the next day in India", () => {
    expect(istDate(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
    expect(istDate(new Date("2026-12-04T18:00:00Z"))).toBe("2026-12-04");
  });
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-25")).toBe(24);
  });
  it("finds the next anniversary and years elapsed", () => {
    expect(nextAnniversary("2020-12-10", "2026-12-05")).toEqual({ days: 5, years: 6 });
    expect(nextAnniversary("2020-12-01", "2026-12-05")).toEqual({ days: 361, years: 7 });
  });
});

describe("format", () => {
  it("normalises Indian phone numbers", () => {
    expect(normPhone("+91 98480 11223")).toBe("9848011223");
    expect(normPhone("098480-11223")).toBe("9848011223");
    expect(normPhone("12345")).toBe("12345");
  });
  it("builds WhatsApp links with country code and encoded text", () => {
    expect(waLink("98480 11223", "Hi & bye")).toBe("https://wa.me/919848011223?text=Hi%20%26%20bye");
    expect(waLink("123", "x")).toBeNull();
  });
  it("validates PAN", () => {
    expect(PAN_RE.test("ABCPR1234K")).toBe(true);
    expect(PAN_RE.test("abcpr1234k")).toBe(false);
  });
});

describe("rupees in words (Indian system)", () => {
  it.each([
    [0, "Zero Rupees Only"],
    [25000, "Twenty Five Thousand Rupees Only"],
    [100000, "One Lakh Rupees Only"],
    [1234567, "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees Only"],
    [10000000, "One Crore Rupees Only"],
    [500.5, "Five Hundred Rupees and Fifty Paise Only"],
  ])("%s", (n, w) => expect(rupeesInWords(n)).toBe(w));
});

describe("friendly database errors", () => {
  it("translates business-rule exceptions", () => {
    expect(friendly({ message: "insufficient_stock: only 5 in stock" })).toMatch(/Not enough stock/);
    expect(friendly({ message: "fund_exceeded: only 500.00 left from that donation" })).toMatch(/500\.00/);
  });
  it("translates RLS and unique violations without leaking internals", () => {
    expect(friendly({ message: 'invalid input value for enum app_role: "volunteer"' })).toMatch(/not set up in your database/);
    expect(friendly({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/not allowed/);
    expect(friendly({ code: "23505", message: 'duplicate key value violates unique constraint "donor_bookings_slot_uq"' })).toMatch(/just been booked/);
    expect(friendly({ message: 'relation "x" does not exist' })).toBe("Something went wrong. Please try again.");
  });
});

describe("role menus", () => {
  const hrefs = (r: Parameters<typeof navFor>[0], hidden?: Set<string>) => navFor(r, hidden).map((n) => n.href);
  it("shows each role only its own menu", () => {
    expect(hrefs("kitchen")).toEqual(["/", "/stock", "/meals", "/purchasing", "/operations", "/settings"]);
    expect(hrefs("frontdesk")).toEqual(["/", "/visitors", "/settings"]);
    expect(hrefs("donor")).toEqual(["/", "/bookings", "/donations", "/settings"]);
    expect(hrefs("volunteer")).toEqual(["/", "/people", "/settings"]);
    expect(hrefs("accountant")).not.toContain("/stock");
    expect(hrefs("admin").length).toBe(16);
  });
  it("lets an admin hide items, but never adds any", () => {
    expect(hrefs("kitchen", new Set(["/purchasing"]))).not.toContain("/purchasing");
    expect(hrefs("kitchen", new Set(["/donations"]))).not.toContain("/donations");
  });
});

describe("password rules", () => {
  it("accepts a good matching password", () => expect(checkNewPassword("Sai-Seva-2026!", "Sai-Seva-2026!")).toBeNull());
  it("rejects short, mismatched and repeated-character passwords", () => {
    expect(checkNewPassword("short", "short")).toMatch(/at least 10/);
    expect(checkNewPassword("Sai-Seva-2026!", "Sai-Seva-2027!")).toMatch(/do not match/);
    expect(checkNewPassword("aaaaaaaaaaaa", "aaaaaaaaaaaa")).toMatch(/repeated/);
  });
});
