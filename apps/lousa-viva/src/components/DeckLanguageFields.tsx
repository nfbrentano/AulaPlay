"use client";

import type { ContentLanguage } from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import { Field } from "@/components/ui";
import {
  DEFAULT_CONTENT_LANGUAGE,
  toContentLanguage,
} from "@/lib/content-language";

const LANGUAGES: readonly ContentLanguage[] = ["pt", "en", "es", "fr"];

interface DeckLanguageFieldsProps {
  language?: ContentLanguage;
  optionsLanguage?: ContentLanguage;
  onChange: (next: {
    language: ContentLanguage;
    optionsLanguage?: ContentLanguage;
  }) => void;
}

export function DeckLanguageFields({
  language = DEFAULT_CONTENT_LANGUAGE,
  optionsLanguage,
  onChange,
}: DeckLanguageFieldsProps) {
  const { t } = useLocale();
  const options = LANGUAGES.map((code) => (
    <option key={code} value={code}>
      {t.readAloud.languages[code]}
    </option>
  ));

  return (
    <div className="mt-3 flex flex-wrap gap-3">
      <Field
        id="deck-language"
        label={t.readAloud.deckLanguageLabel}
        hint={t.readAloud.deckLanguageHint}
      >
        {(control) => (
          <select
            {...control}
            value={language}
            onChange={(event) =>
              onChange({
                language:
                  toContentLanguage(event.target.value) ??
                  DEFAULT_CONTENT_LANGUAGE,
                optionsLanguage,
              })
            }
          >
            {options}
          </select>
        )}
      </Field>
      <Field
        id="deck-options-language"
        label={t.readAloud.deckOptionsLanguageLabel}
      >
        {(control) => (
          <select
            {...control}
            value={optionsLanguage ?? ""}
            onChange={(event) =>
              onChange({
                language,
                optionsLanguage: toContentLanguage(event.target.value),
              })
            }
          >
            <option value="">{t.readAloud.sameAsQuestions}</option>
            {options}
          </select>
        )}
      </Field>
    </div>
  );
}
