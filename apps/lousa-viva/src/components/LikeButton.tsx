"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import { hasLiked, setLiked, type PublicationCard } from "@/lib/school-library";

export function LikeButton({
  schoolId,
  card,
  uid,
  onTotal,
  onError,
}: {
  schoolId: string;
  card: PublicationCard;
  uid: string;
  onTotal: (likeCount: number) => void;
  onError: () => void;
}) {
  const { t } = useLocale();
  const [liked, setState] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const { publicationId, publishedAt } = card;

  useEffect(() => {
    let cancelled = false;
    void hasLiked(schoolId, { publicationId, publishedAt }, uid)
      .catch(() => false)
      .then((value) => {
        if (!cancelled) setState(value);
      });
    return () => {
      cancelled = true;
    };
  }, [schoolId, publicationId, publishedAt, uid]);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      onTotal(await setLiked(schoolId, publicationId, uid, !liked));
      setState(!liked);
    } catch {
      onError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <GameButton
      variant="secondary"
      size="sm"
      pressed={liked === true}
      aria-pressed={liked === true}
      // Not `disabled` while saving: that would drop the keyboard focus.
      disabled={liked === null}
      aria-disabled={busy || undefined}
      aria-label={
        liked
          ? `${t.library.liked}: ${card.title}`
          : formatMessage(t.library.likeAria, { title: card.title })
      }
      onClick={() => void toggle()}
    >
      {liked ? t.library.liked : t.library.like}
    </GameButton>
  );
}
