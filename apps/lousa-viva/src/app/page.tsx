import { LauncherClient } from "@/components/LauncherClient";
import { isStacySimulatorEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <LauncherClient simulatorEnabled={isStacySimulatorEnabled()} />
    </main>
  );
}
