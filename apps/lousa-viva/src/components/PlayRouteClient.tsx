"use client";

import type { PublicGameSession } from "@lousa-viva/contracts";
import { ArenaClient } from "@/components/ArenaClient";
import { resolveDynamicRouteParam } from "@/lib/route-params";

interface PlayRouteClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
}

export function PlayRouteClient({
  sessionId: propSessionId,
  initialSession,
}: PlayRouteClientProps) {
  const sessionId = resolveDynamicRouteParam(
    propSessionId,
    "session",
    /^\/play\/([^/]+)/,
  );

  return <ArenaClient sessionId={sessionId} initialSession={initialSession} />;
}
