import type { GameDeck } from "@lousa-viva/contracts";
import { getSessionStore } from "@/lib/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ deckId: string }> },
): Promise<Response> {
  const { deckId } = await context.params;
  if (!deckId) {
    return Response.json(
      { error: "INVALID_DECK", message: "Deck inválido." },
      { status: 400 },
    );
  }

  const deck = await getSessionStore().get<GameDeck>(`deck:${deckId}`);
  if (!deck) {
    return Response.json(
      { error: "DECK_NOT_FOUND", message: "Baralho não encontrado ou expirado." },
      { status: 404 },
    );
  }

  return Response.json(deck, { status: 200 });
}
