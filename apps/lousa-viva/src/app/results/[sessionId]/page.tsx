import {
  toPublicGameSession,
  type GameSession,
  type GameSessionSummary,
} from "@lousa-viva/contracts";
import { ResultsClient } from "@/components/ResultsClient";
import { getAllowedStacyOrigins } from "@/lib/env";
import { getSessionStore } from "@/lib/session-store";
import { validateReturnUrl } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

interface ResultsPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { sessionId } = await params;
  const store = getSessionStore();

  const [session, serverSummary] = await Promise.all([
    store.get<GameSession>(`session:${sessionId}`),
    store.get<GameSessionSummary>(`summary:${sessionId}`),
  ]);

  const publicSession = session ? toPublicGameSession(session) : null;
  const safeReturnUrl = validateReturnUrl(
    publicSession?.returnUrl,
    getAllowedStacyOrigins(),
  );

  return (
    <ResultsClient
      sessionId={sessionId}
      initialSummary={serverSummary}
      initialSession={publicSession}
      safeReturnUrl={safeReturnUrl}
    />
  );
}
