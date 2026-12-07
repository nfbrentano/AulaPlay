import { toPublicGameSession, type GameSession } from "@lousa-viva/contracts";
import { LobbyClient } from "@/components/LobbyClient";
import { getAllowedStacyOrigins } from "@/lib/env";
import { getSessionStore } from "@/lib/session-store";
import { validateReturnUrl } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

interface LobbyPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function LobbyPage({ params }: LobbyPageProps) {
  const { sessionId } = await params;
  const session = await getSessionStore().get<GameSession>(
    `session:${sessionId}`,
  );

  const publicSession = session ? toPublicGameSession(session) : null;
  const safeReturnUrl = validateReturnUrl(
    publicSession?.returnUrl,
    getAllowedStacyOrigins(),
  );

  return (
    <LobbyClient
      sessionId={sessionId}
      initialSession={publicSession}
      safeReturnUrl={safeReturnUrl}
    />
  );
}
