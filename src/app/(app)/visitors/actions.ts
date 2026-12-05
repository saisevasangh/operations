"use server";
import { z } from "zod";
import { run, must, fd, num } from "@/lib/action";
import { FRONT } from "@/lib/auth-roles";
import { uploadImage } from "@/lib/storage";

const v = z.object({ name: z.string().min(1, "Enter the visitor's name").max(100), phone: z.string().max(20).optional(), purpose: z.string().min(1).max(60),
  host: z.string().max(80).optional(), people: num(1).max(500), expected_at: z.string().optional() });

export async function checkIn(mode: "now" | "pre", form: FormData) {
  return run(FRONT, async ({ s }) => {
    const x = v.parse(fd(form));
    const photo = mode === "now" ? await uploadImage("visitor-photos", form.get("photo")) : null;
    let expected: string | null = null;
    if (mode === "pre") { if (!x.expected_at) throw new Error("name_required"); expected = new Date(x.expected_at + "+05:30").toISOString(); }
    must(await s.from("visitors").insert({ name: x.name, phone: x.phone ?? null, purpose: x.purpose, host: x.host ?? "Front desk", people: x.people,
      source: mode === "now" ? "desk" : "pre", expected_at: expected, checked_in_at: mode === "now" ? new Date().toISOString() : null, photo_path: photo }));
    return { msg: mode === "now" ? `${x.name} checked in` : "Pre-registered" };
  });
}
export async function checkOut(id: string) {
  return run(FRONT, async ({ s }) => { must(await s.from("visitors").update({ checked_out_at: new Date().toISOString() }).eq("id", id).is("checked_out_at", null).not("checked_in_at", "is", null)); return { msg: "Checked out" }; });
}
export async function arrive(id: string) {
  return run(FRONT, async ({ s }) => { must(await s.from("visitors").update({ checked_in_at: new Date().toISOString() }).eq("id", id).is("checked_in_at", null)); return { msg: "Checked in" }; });
}
