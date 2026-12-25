"use client";

import { useEffect, useState } from "react";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { ArenaClient } from "@/components/ArenaClient";
import { QrLiveArenaClient } from "@/components/QrLiveArenaClient";
import { useLocale } from "@/components/LocaleProvider";
import { validatePin } from "@/lib/pin";
import { useDynamicRouteParam } from "@/lib/route-params";

interface PlayRouteClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
}

export function PlayRouteClient({
  sessionId: propSessionId,
  initialSession,
}: PlayRouteClientProps) {
  const { t } = useLocale();
  const sessionId = useDynamicRouteParam(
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

  if (!checkedQuery || !sessionId) {
    return (
      <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
        <progress aria-label={t.liveRoom.playLoadingAria} className="loading-spinner" />
      </main>
    );
  }

  if (livePin) {
    return (
      <QrLiveArenaClient
        key={sessionId}
        sessionId={sessionId}
        pin={livePin}
        initialSession={initialSession}
      />
    );
  }

  return (
    <ArenaClient
      key={sessionId}
      sessionId={sessionId}
      initialSession={initialSession}
    />
  );
}
