import { requireMe } from "@/lib/auth";
import { Shell } from "@/components/Shell";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  return <Shell me={me}>{children}</Shell>;
}
