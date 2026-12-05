"use server";
import { z } from "zod";
import { run, must, fd, num, day } from "@/lib/action";
import { FRONT } from "@/lib/auth-roles";
import { bust, slotsKey } from "@/lib/cache";
import { SLOTS } from "@/lib/constants";

const b = z.object({ name: z.string().min(1, "Enter the donor's name").max(100), phone: z.string().max(20).optional(), donation_type: z.string().min(1).max(60),
  guests: num(1).max(500), visit_date: day, slot_hour: z.coerce.number().refine((h) => SLOTS.includes(h), "Pick a slot") });

export async function createBooking(form: FormData) {
  return run(FRONT, async ({ s }) => {
    const x = b.parse(fd(form));
    must(await s.from("donor_bookings").insert({ ...x, phone: x.phone ?? null }));
    await bust(slotsKey(x.visit_date));
    return { msg: "Booked" };
  });
}
export async function setBookingStatus(id: string, date: string, status: "cancelled" | "completed") {
  return run(FRONT, async ({ s }) => { must(await s.from("donor_bookings").update({ status }).eq("id", id)); await bust(slotsKey(date)); return { msg: status === "cancelled" ? "Cancelled" : "Marked visited" }; });
}
