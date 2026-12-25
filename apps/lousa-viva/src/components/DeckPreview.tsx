"use client";

import type { GameDeck } from "@lousa-viva/contracts/schemas";
import { useLocale } from "@/components/LocaleProvider";

/** Every question with its options, the right answer marked. */
export function DeckPreview({ deck }: { deck: GameDeck }) {
  const { t } = useLocale();
  return (
    <ol className="mt-2 list-decimal space-y-3 pl-5">
      {deck.questions.map((question) => (
        <li key={question.id}>
          <p className="font-semibold">{question.prompt}</p>
          {question.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={question.imageUrl} alt="" className="max-h-40" />
          )}
          <ul>
            {question.options.map((option) => (
              <li key={option.id}>
                {option.id}) {option.text}
                {option.id === question.correctOptionId && (
                  <strong> ✓ {t.library.correct}</strong>
                )}
              </li>
            ))}
          </ul>
          {question.explanation && (
            <p className="text-content-muted">{question.explanation}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
