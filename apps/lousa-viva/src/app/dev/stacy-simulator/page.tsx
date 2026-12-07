import { notFound } from "next/navigation";
import { StacySimulatorClient } from "@/components/StacySimulatorClient";
import { DEMO_LESSONS } from "@/data/demo-lessons";
import { isStacySimulatorEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function StacySimulatorPage() {
  if (!isStacySimulatorEnabled()) {
    notFound();
  }

  return <StacySimulatorClient demo={DEMO_LESSONS[0]!} />;
}
