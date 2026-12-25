import { LauncherClient } from "@/components/LauncherClient";
import { isStacySimulatorEnabled } from "@/lib/env";

export default function HomePage() {
  return (
    <LauncherClient simulatorEnabled={isStacySimulatorEnabled()} />
  );
}
