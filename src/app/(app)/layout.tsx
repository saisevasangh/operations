import { requireMe } from "@/lib/auth";
import { Shell } from "@/components/Shell";
import { getHidden } from "@/lib/menu-access";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const hidden = [...(await getHidden(me.role))];
  return <Shell me={me} hidden={hidden}>{children}</Shell>;
}
