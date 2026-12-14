import { LaunchClient } from "@/components/LaunchClient";
import { getAllowedStacyOrigins } from "@/lib/env";

export default function LaunchPage() {
  const allowedOrigins = getAllowedStacyOrigins();

  return (
    <LaunchClient
      allowedStacyOrigins={allowedOrigins}
    />
  );
}
