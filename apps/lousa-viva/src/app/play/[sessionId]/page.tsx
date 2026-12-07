import { toPublicGameSession, type GameSession } from "@lousa-viva/contracts";
import { ArenaClient } from "@/components/ArenaClient";
import { QrLiveArenaClient } from "@/components/QrLiveArenaClient";
import { getSessionStore } from "@/lib/session-store";

export const dynamic = "force-dynamic";

interface PlayPageProps {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ mode?: string; pin?: string }>;
}

export default async function PlayPage({
  params,
  searchParams,
}: PlayPageProps) {
  const [{ sessionId }, query] = await Promise.all([params, searchParams]);
  const session = await getSessionStore().get<GameSession>(
    `session:${sessionId}`,
  );
  const publicSession = session ? toPublicGameSession(session) : null;

  if (query.mode === "qr_live" && query.pin) {
    return (
      <QrLiveArenaClient
        sessionId={sessionId}
        pin={query.pin}
        initialSession={publicSession}
      />
    );
  }

  return <ArenaClient sessionId={sessionId} initialSession={publicSession} />;
}
