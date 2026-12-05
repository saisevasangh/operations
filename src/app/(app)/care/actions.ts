"use server";
import { run, must, day } from "@/lib/action";
import { BOSS } from "@/lib/auth-roles";
import { todayIST } from "@/lib/dates";

export async function setConsent(id: string, give: boolean) {
  return run(BOSS, async ({ s }) => { must(await s.from("beneficiaries").update({ consent_on: give ? day.parse(todayIST()) : null }).eq("id", id)); return { msg: give ? "Consent recorded" : "Consent withdrawn" }; });
}
