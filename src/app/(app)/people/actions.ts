"use server";
import { z } from "zod";
import { run, must, fd, num, day } from "@/lib/action";
import { PEOPLE } from "@/lib/auth-roles";
import { SHIFT_SLOTS } from "@/lib/constants";

const sh = z.object({ volunteer_id: z.string().uuid("Choose a volunteer"), shift_date: day, slot: z.enum(SHIFT_SLOTS as [string, ...string[]]) });
export async function scheduleShift(form: FormData) {
  return run(PEOPLE, async ({ s }) => { must(await s.from("volunteer_shifts").insert(sh.parse(fd(form)))); return { msg: "Shift scheduled" }; });
}
export async function markShift(id: string, status: "present" | "absent", form?: FormData) {
  return run(PEOPLE, async ({ s }) => {
    const hours = status === "present" ? num(0.5).max(24).parse(form ? fd(form).hours : 4) : null;
    must(await s.from("volunteer_shifts").update({ status, hours }).eq("id", id)); return { msg: status === "present" ? "Marked present" : "Marked absent" };
  });
}
export async function setAttendance(benId: string, date: string, meal: string, present: boolean) {
  return run(PEOPLE, async ({ s }) => {
    day.parse(date);
    if (present) must(await s.from("meal_attendance").upsert({ beneficiary_id: benId, att_date: date, meal }));
    else must(await s.from("meal_attendance").delete().eq("beneficiary_id", benId).eq("att_date", date).eq("meal", meal));
  });
}
