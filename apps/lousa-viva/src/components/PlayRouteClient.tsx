"use client";

import { useEffect, useState } from "react";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { ArenaClient } from "@/components/ArenaClient";
import { QrLiveArenaClient } from "@/components/QrLiveArenaClient";
import { validatePin } from "@/lib/pin";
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
  const [livePin, setLivePin] = useState<string | null>(null);
  const [checkedQuery, setCheckedQuery] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      setCheckedQuery(true);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const valid = validatePin(params.get("livePin") ?? "");
    setLivePin(valid);
    setCheckedQuery(true);
  }, []);

  if (!checkedQuery) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
        <progress aria-label="Carregando arena" className="loading-spinner" />
      </main>
    );
  }

  if (livePin) {
    return (
      <QrLiveArenaClient
        sessionId={sessionId}
        pin={livePin}
        initialSession={initialSession}
      />
    );
  }

  return <ArenaClient sessionId={sessionId} initialSession={initialSession} />;
}
