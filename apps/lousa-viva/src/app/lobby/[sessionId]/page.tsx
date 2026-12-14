import { toPublicGameSession, type GameSession } from "@lousa-viva/contracts";
import { LobbyClient } from "@/components/LobbyClient";
import { getAllowedStacyOrigins } from "@/lib/env";
import { getSessionStore } from "@/lib/session-store";
import { validateReturnUrl } from "@/lib/url-safety";

export function generateStaticParams() {
  return [{ sessionId: "session" }];
}

interface LobbyPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function LobbyPage({ params }: LobbyPageProps) {
  const { sessionId } = await params;
  const isStaticBuild = process.env.NEXT_STATIC_EXPORT === "true";
  const session = isStaticBuild
    ? null
    : await getSessionStore().get<GameSession>(`session:${sessionId}`);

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
