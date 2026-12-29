import { isAuthEnabled, requireTeamAuth } from "@/lib/auth";
import { StrategyExplorer } from "@/components/StrategyExplorer";
import { TeamLoginGate } from "@/components/TeamLoginGate";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authEnabled = isAuthEnabled();
  const auth = await requireTeamAuth();

  if (authEnabled && !auth.ok) {
    return <TeamLoginGate />;
  }

  return (
    <StrategyExplorer
      authEnabled={authEnabled}
      userName={auth.ok ? auth.name : "team"}
    />
  );
}
