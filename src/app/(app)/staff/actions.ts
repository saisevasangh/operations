"use server";
import { run, must, day } from "@/lib/action";
import { BOSS } from "@/lib/auth-roles";
import { todayIST } from "@/lib/dates";

export async function setStaffAttendance(date: string, staffId: string, present: boolean) {
  return run(BOSS, async ({ s }) => {
    day.parse(date);
    if (date > todayIST()) throw new Error("date_in_future");
    if (present) must(await s.from("staff_attendance").upsert({ staff_id: staffId, att_date: date }));
    else must(await s.from("staff_attendance").delete().eq("staff_id", staffId).eq("att_date", date));
  });
}
