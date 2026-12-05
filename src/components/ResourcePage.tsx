import { sb } from "@/lib/supabase/server";
import { RESOURCES } from "@/lib/resources";
import { withOptions } from "@/lib/options";
import { ResourceTable } from "./ResourceTable";
import type { Role } from "@/lib/auth-roles";

/** Server component: loads rows (under the user's RLS) and renders the generic CRUD table. */
export async function ResourcePage({ rkey, role, empty, filter }: { rkey: string; role: Role; empty?: string; filter?: (q: any) => any }) {
  const r = RESOURCES[rkey];
  const s = await sb();
  let q: any = s.from(r.table).select(r.select).order(r.order[0], { ascending: r.order[1] }).limit(1000);
  if (r.archiveFilter) q = q.eq("active", true);
  if (filter) q = filter(q);
  const [{ data, error }, fields] = await Promise.all([q, withOptions(r)]);
  if (error) throw new Error(error.message);
  return <ResourceTable rkey={rkey} singular={r.singular} fields={fields} cols={r.cols} rows={data ?? []} canWrite={r.write.includes(role)} deleteMode={r.deleteMode} empty={empty} />;
}
