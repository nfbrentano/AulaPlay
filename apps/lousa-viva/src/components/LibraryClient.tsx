"use client";

import type { GameDeck } from "@lousa-viva/contracts/schemas";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DeckPreview } from "@/components/DeckPreview";
import { useLocale } from "@/components/LocaleProvider";
import { UserMenu } from "@/components/UserMenu";
import {
  ArrowLeftIcon,
  ConfirmDialog,
  Dialog,
  Field,
  GameButton,
} from "@/components/ui";
import {
  buildApiUrl,
  ingestDeckClient,
  saveClientIngestWarning,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import { formatMessage } from "@/lib/i18n";
import { saveTeacherDeck, saveTeacherSession } from "@/lib/teacher-firestore";
import {
  buildDeckFromLibrary,
  isLibraryEnabled,
  listPublications,
  loadLibraryContext,
  loadPublicationDeck,
  pickSchool,
  recordUse,
  rememberSchool,
  retirePublication,
  type LibraryContext,
  type PublicationCard,
} from "@/lib/school-library";

const BOX = "rounded-2xl border border-line bg-surface p-4 sm:p-6";

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useLocale();
  return (
    <div role="alert" className={BOX}>
      <p className="mb-3">{t.library.loadError}</p>
      <GameButton variant="secondary" onClick={onRetry}>
        {t.library.retry}
      </GameButton>
    </div>
  );
}

export function LibraryClient() {
  const { t } = useLocale();
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const uid = user?.uid;
  const [context, setContext] = useState<LibraryContext | null>(null);
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isLibraryEnabled()) router.replace("/");
    else if (isConfigured && !authLoading && !user) {
      router.replace("/login?next=%2Flibrary");
    }
  }, [authLoading, isConfigured, router, user]);

  const load = useCallback(async () => {
    if (!uid || !isLibraryEnabled()) return;
    setFailed(false);
    try {
      const next = await loadLibraryContext(uid);
      setContext(next);
      setSchoolId(pickSchool(uid, next.schools));
    } catch {
      setFailed(true);
    }
  }, [uid]);

  useEffect(() => {
    void load();
  }, [load]);

  const school = context?.schools.find((s) => s.schoolId === schoolId);

  return (
    <main className="mobile-safe-shell min-h-dvh bg-page text-content">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className={`flex flex-wrap items-center justify-between gap-4 ${BOX}`}>
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{t.library.title}</h1>
            <p className="mt-1 text-sm text-content-muted">
              {school && context!.schools.length === 1 ? school.name : t.library.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <GameButton variant="secondary" href="/" leftIcon={<ArrowLeftIcon />}>
              {t.common.backHome}
            </GameButton>
            <UserMenu />
          </div>
        </header>

        {failed ? (
          <LoadError onRetry={() => void load()} />
        ) : !context || !uid ? (
          <p role="status">{t.common.loading}</p>
        ) : !school ? (
          <div className={BOX}>
            <h2 className="font-bold">{t.library.noSchoolTitle}</h2>
            <p className="mt-1">{t.library.noSchoolBody}</p>
          </div>
        ) : (
          <>
            {context.schools.length > 1 && (
              <Field label={t.library.school}>
                {(control) => (
                  <select
                    {...control}
                    value={school.schoolId}
                    onChange={(e) => {
                      rememberSchool(uid, e.target.value);
                      setSchoolId(e.target.value);
                    }}
                  >
                    {context.schools.map((s) => (
                      <option key={s.schoolId} value={s.schoolId}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            {/* Keyed so that nothing of one school shows under another. */}
            <SchoolGames key={school.schoolId} uid={uid} schoolId={school.schoolId} />
          </>
        )}
      </div>
    </main>
  );
}

function SchoolGames({ uid, schoolId }: { uid: string; schoolId: string }) {
  const { t } = useLocale();
  const [items, setItems] = useState<PublicationCard[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [preview, setPreview] = useState<PublicationCard | null>(null);
  const [retiring, setRetiring] = useState<PublicationCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();

  /** Counting is secondary: failing to count never blocks copying or playing. */
  async function countUse(card: PublicationCard) {
    try {
      if (await recordUse(schoolId, card.publicationId, uid)) {
        setItems((current) =>
          current.map((c) =>
            c.publicationId === card.publicationId
              ? { ...c, useCount: c.useCount + 1 }
              : c,
          ),
        );
      }
    } catch {
      // The game was already copied or opened.
    }
  }

  async function copy(card: PublicationCard) {
    setBusy(true);
    setNotice("");
    try {
      const deck = buildDeckFromLibrary(
        await loadPublicationDeck(schoolId, card.publicationId),
        card,
      );
      if (!(await saveTeacherDeck(uid, deck, "library_copy"))) {
        throw new Error("not saved");
      }
      await countUse(card);
      setNotice(formatMessage(t.library.copied, { title: card.title }));
    } catch {
      setNotice(t.library.genericError);
    } finally {
      setBusy(false);
    }
  }

  /** Opens the lobby without creating a deck; only the match goes to history. */
  async function play(card: PublicationCard) {
    setBusy(true);
    setNotice("");
    try {
      const deck = buildDeckFromLibrary(
        await loadPublicationDeck(schoolId, card.publicationId),
        card,
      );
      let sessionId: string;
      if (shouldUseClientSideIngest()) {
        const result = ingestDeckClient(deck, { source: "manual_import" });
        sessionId = result.sessionId;
        const saved = await saveTeacherSession(uid, result.publicSession, {
          status: "lobby",
        }).catch(() => false);
        if (!saved) saveClientIngestWarning(sessionId, t.library.historyNotSaved);
      } else {
        const response = await fetch(buildApiUrl("/api/sessions/from-deck"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameDeck: deck }),
        });
        const data = (await response.json()) as { sessionId?: string };
        if (!response.ok || !data.sessionId) throw new Error("not opened");
        sessionId = data.sessionId;
        hydrateMatchFromIngest({ sessionId, gameDeck: deck, source: "manual_import" });
      }
      await countUse(card);
      router.push(`/lobby/${sessionId}`);
    } catch {
      setNotice(t.library.genericError);
      setBusy(false);
    }
  }

  const load = useCallback(
    async (after: QueryDocumentSnapshot | null) => {
      setStatus("loading");
      try {
        const page = await listPublications(schoolId, after);
        setItems((current) => (after ? [...current, ...page.items] : page.items));
        setCursor(page.cursor);
        setStatus("ready");
      } catch {
        setStatus("failed");
      }
    },
    [schoolId],
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  async function retire(card: PublicationCard) {
    setBusy(true);
    try {
      await retirePublication(schoolId, card.publicationId);
      setItems((current) =>
        current.filter((c) => c.publicationId !== card.publicationId),
      );
      setNotice(formatMessage(t.library.retiredGame, { title: card.title }));
    } catch {
      setNotice(t.library.genericError);
    } finally {
      setBusy(false);
      setRetiring(null);
    }
  }

  const authorLines = (card: PublicationCard) => (
    <>
      <p>
        {formatMessage(t.library.publishedBy, {
          name: card.authorName ?? t.library.removedAuthor,
        })}
      </p>
      {card.originalAuthorUid && (
        <p>
          {formatMessage(t.library.originalBy, {
            name: card.originalAuthorName ?? t.library.removedAuthor,
          })}
        </p>
      )}
    </>
  );

  const meta = (card: PublicationCard) =>
    [
      formatMessage(t.decks.questionsMeta, { count: card.questionCount }),
      card.subject,
      card.grade,
      card.bnccCodes.join(", "),
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <section aria-label={t.library.title} className="space-y-3">
      <p role="status" className="empty:hidden">
        {status === "loading"
          ? t.common.loading
          : notice ||
            (items.length > 0
              ? formatMessage(t.library.shown, { count: items.length })
              : "")}
      </p>

      {status === "ready" && items.length === 0 && (
        <div className={BOX}>
          <h2 className="font-bold">{t.library.emptyTitle}</h2>
          <p className="mb-3 mt-1">{t.library.emptyBody}</p>
          <GameButton variant="primary" href="/">
            {t.library.goToDecks}
          </GameButton>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((card) => (
          <li key={card.publicationId} className={`flex flex-col gap-2 ${BOX}`}>
            <h2 className="break-words font-bold">{card.title}</h2>
            <p className="text-sm text-content-muted">{meta(card)}</p>
            <div className="text-sm">{authorLines(card)}</div>
            <p className="text-sm text-content-muted">
              {formatMessage(t.library.useCount, { count: card.useCount })}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              <GameButton
                variant="primary"
                size="sm"
                disabled={busy}
                aria-label={formatMessage(t.library.playAria, { title: card.title })}
                onClick={() => void play(card)}
              >
                {t.library.playBtn}
              </GameButton>
              {card.authorUid !== uid && (
                <GameButton
                  variant="secondary"
                  accent="indigo"
                  size="sm"
                  disabled={busy}
                  aria-label={formatMessage(t.library.copyAria, { title: card.title })}
                  onClick={() => void copy(card)}
                >
                  {t.library.copyBtn}
                </GameButton>
              )}
              <GameButton
                variant="secondary"
                accent="indigo"
                size="sm"
                aria-label={formatMessage(t.library.previewAria, { title: card.title })}
                onClick={() => setPreview(card)}
              >
                {t.library.previewBtn}
              </GameButton>
              {card.authorUid === uid && (
                <GameButton
                  variant="danger"
                  size="sm"
                  aria-label={formatMessage(t.library.retireGameAria, { title: card.title })}
                  onClick={() => setRetiring(card)}
                >
                  {t.library.retireBtn}
                </GameButton>
              )}
            </div>
          </li>
        ))}
      </ul>

      {status === "failed" && <LoadError onRetry={() => void load(cursor)} />}
      {status === "ready" && cursor && (
        <GameButton variant="secondary" onClick={() => void load(cursor)}>
          {t.library.loadMore}
        </GameButton>
      )}

      {preview && (
        <PreviewDialog
          key={preview.publicationId}
          schoolId={schoolId}
          card={preview}
          onClose={() => setPreview(null)}
        >
          <p>{meta(preview)}</p>
          {authorLines(preview)}
        </PreviewDialog>
      )}

      <ConfirmDialog
        open={retiring !== null}
        title={formatMessage(t.library.retireGameTitle, { title: retiring?.title ?? "" })}
        confirmLabel={t.library.retireAction}
        cancelLabel={t.library.keepAction}
        busy={busy}
        onCancel={() => setRetiring(null)}
        onConfirm={() => retiring && void retire(retiring)}
      >
        {t.library.retireBody}
      </ConfirmDialog>
    </section>
  );
}

function PreviewDialog({
  schoolId,
  card,
  onClose,
  children,
}: {
  schoolId: string;
  card: PublicationCard;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  const [deck, setDeck] = useState<GameDeck | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setDeck(await loadPublicationDeck(schoolId, card.publicationId));
    } catch {
      setFailed(true);
    }
  }, [schoolId, card.publicationId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={card.title}
      footer={
        <GameButton variant="secondary" onClick={onClose}>
          {t.common.close}
        </GameButton>
      }
    >
      {children}
      {failed ? (
        <LoadError onRetry={() => void load()} />
      ) : deck ? (
        <DeckPreview deck={deck} />
      ) : (
        <p role="status">{t.common.loading}</p>
      )}
    </Dialog>
  );
}
