import { listPrompts } from "@/lib/vault";
import { VaultWorkspace } from "@/components/vault/VaultWorkspace";

export const dynamic = "force-dynamic";

export default async function VaultPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string; new?: string }>;
}) {
  const sp = await searchParams;
  const { prompts, stats } = listPrompts();

  return (
    <VaultWorkspace
      initialPrompts={prompts}
      initialStats={stats}
      initialSelectedSlug={sp.prompt}
      initialCreateOpen={sp.new === "1"}
    />
  );
}
