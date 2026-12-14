"use client";

import { useEffect, useState } from "react";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { ArenaClient } from "@/components/ArenaClient";
import { QrLiveArenaClient } from "@/components/QrLiveArenaClient";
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
  const [query, setQuery] = useState<{ mode?: string; pin?: string }>({});

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQuery({
      mode: sp.get("mode") ?? undefined,
      pin: sp.get("pin") ?? undefined,
    });
  }, []);

  if (query.mode === "qr_live" && query.pin) {
    return (
      <QrLiveArenaClient
        sessionId={sessionId}
        pin={query.pin}
        initialSession={initialSession}
      />
    );
  }

  return <ArenaClient sessionId={sessionId} initialSession={initialSession} />;
}
