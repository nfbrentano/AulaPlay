import { toPublicGameSession, type GameSession } from "@lousa-viva/contracts";
import { PlayRouteClient } from "@/components/PlayRouteClient";
import { getSessionStore } from "@/lib/session-store";

export function generateStaticParams() {
  return [{ sessionId: "session" }];
}

interface PlayPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function PlayPage({ params }: PlayPageProps) {
  const { sessionId } = await params;
  const isStaticBuild = process.env.NEXT_STATIC_EXPORT === "true";
  const session = isStaticBuild
    ? null
    : await getSessionStore().get<GameSession>(`session:${sessionId}`);
  const publicSession = session ? toPublicGameSession(session) : null;

  return (
    <PlayRouteClient sessionId={sessionId} initialSession={publicSession} />
  );
}
