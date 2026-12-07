import { NextResponse, type NextRequest } from "next/server";
import { sb } from "@/lib/supabase/server";

/** Handles the link in password-reset emails. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = req.nextUrl.searchParams.get("next") ?? "/reset-password";
  if (code) {
    const s = await sb();
    const { error } = await s.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next.startsWith("/") && !next.startsWith("//") ? next : "/reset-password", req.url));
  }
  return NextResponse.redirect(new URL("/login?e=link", req.url));
}
