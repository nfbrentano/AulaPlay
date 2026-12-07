import { LauncherClient } from "@/components/LauncherClient";
import { DEMO_LESSONS } from "@/data/demo-lessons";
import { isStacySimulatorEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <LauncherClient
        demos={DEMO_LESSONS}
        simulatorEnabled={isStacySimulatorEnabled()}
      />
    </main>
  );
}
