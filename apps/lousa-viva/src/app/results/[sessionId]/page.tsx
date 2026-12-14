import {
  toPublicGameSession,
  type GameSession,
  type GameSessionSummary,
} from "@lousa-viva/contracts";
import { ResultsClient } from "@/components/ResultsClient";
import { getAllowedStacyOrigins } from "@/lib/env";
import { getSessionStore } from "@/lib/session-store";
import { validateReturnUrl } from "@/lib/url-safety";

export function generateStaticParams() {
  return [{ sessionId: "session" }];
}

interface ResultsPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { sessionId } = await params;
  const isStaticBuild = process.env.NEXT_STATIC_EXPORT === "true";

  const [session, serverSummary] = isStaticBuild
    ? [null, null]
    : await Promise.all([
        getSessionStore().get<GameSession>(`session:${sessionId}`),
        getSessionStore().get<GameSessionSummary>(`summary:${sessionId}`),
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
