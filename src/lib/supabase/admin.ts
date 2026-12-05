import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let client: SupabaseClient<any, "public", any> | undefined;
/**
 * Service-role client: BYPASSES RLS. Only for (a) public booking / check-in routes after
 * rate-limit + validation, (b) the QStash cron, (c) admin user management. Never import in UI code.
 */
export function admin() {
  if (!client) {
    const e = env();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client = createClient<any>(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
