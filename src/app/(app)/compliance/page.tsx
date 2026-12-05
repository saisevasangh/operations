import { requireMe, FIN } from "@/lib/auth";
import { ResourcePage } from "@/components/ResourcePage";
import { View, Section } from "@/components/ui";

export default async function Compliance() {
  const me = await requireMe(FIN, "/compliance");
  return <View><Section title="Deadlines"><ResourcePage rkey="deadlines" role={me.role} /></Section><Section title="Documents & registrations"><ResourcePage rkey="documents" role={me.role} /></Section></View>;
}
