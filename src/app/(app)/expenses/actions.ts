"use server";
import { run, must } from "@/lib/action";
import { BOSS } from "@/lib/auth-roles";

export async function approveExpense(id: string) {
  return run(BOSS, async ({ s }) => { must(await s.rpc("approve_expense", { p_id: id })); return { msg: "Approved" }; });
}
