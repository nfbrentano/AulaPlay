import { LauncherClient } from "@/components/LauncherClient";
import { isStacySimulatorEnabled } from "@/lib/env";

export default function HomePage() {
  return (
    <main id="main" className="min-h-dvh bg-page">
      <LauncherClient simulatorEnabled={isStacySimulatorEnabled()} />
    </main>
  );
}
