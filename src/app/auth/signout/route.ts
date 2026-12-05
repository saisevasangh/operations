import { NextResponse, type NextRequest } from "next/server";
import { sb } from "@/lib/supabase/server";

async function out(req: NextRequest) {
  const s = await sb();
  await s.auth.signOut();
  const next = req.nextUrl.searchParams.get("next") ?? "/login";
  return NextResponse.redirect(new URL(next.startsWith("/") && !next.startsWith("//") ? next : "/login", req.url), { status: 303 });
}
export const GET = out;
export const POST = out;
