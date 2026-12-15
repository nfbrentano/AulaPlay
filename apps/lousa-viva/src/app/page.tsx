import { LauncherClient } from "@/components/LauncherClient";
import { isStacySimulatorEnabled } from "@/lib/env";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <LauncherClient simulatorEnabled={isStacySimulatorEnabled()} />
    </main>
  );
}
