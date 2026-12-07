import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Routes reachable without a session. Public forms are protected by Upstash rate limits instead.
const PUBLIC = [/^\/login/, /^\/auth\//, /^\/reset-password/, /^\/book(\/|$)/, /^\/checkin(\/|$)/, /^\/api\/public\//, /^\/api\/jobs\//, /^\/health/, /^\/manifest/, /^\/logo/];

export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // Verifies the JWT locally and refreshes the session cookie when needed.
  const { data } = await supabase.auth.getClaims();
  const path = req.nextUrl.pathname;
  if (!data?.claims && !PUBLIC.some((r) => r.test(path))) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml)$).*)"] };
