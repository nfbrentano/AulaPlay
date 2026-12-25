"use client";

import type { GameDeck } from "@lousa-viva/contracts/schemas";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { DeckPreview } from "@/components/DeckPreview";
import { LikeButton } from "@/components/LikeButton";
import { ReportDialog } from "@/components/ReportDialog";
import { useLocale } from "@/components/LocaleProvider";
import { UserMenu } from "@/components/UserMenu";
import {
  ConfirmDialog,
  Dialog,
  Field,
  GameButton,
  PageHeader,
  PageShell,
} from "@/components/ui";
import {
  buildApiUrl,
  ingestDeckClient,
  saveClientIngestWarning,
  shouldUseClientSideIngest,
} from "@/lib/client-ingest";
import { GRADE_LEVELS, gradeOptionLabel } from "@/lib/grade-levels";
import {
  hasFilters,
  matchesFilters,
  NO_FILTERS,
  type LibraryFilters,
} from "@/lib/library-filters";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import { checkIsAdmin } from "@/lib/admin-firestore";
import { formatMessage } from "@/lib/i18n";
import { retireReported } from "@/lib/library-moderation";
import { saveTeacherDeck, saveTeacherSession } from "@/lib/teacher-firestore";
import {
  buildDeckFromLibrary,
  isLibraryEnabled,
  LIBRARY_PAGE_SIZE,
  listPublications,
  loadLibraryContext,
  loadPublicationDeck,
  pickSchool,
  recordUse,
  rememberSchool,
  retirePublication,
  type LibraryContext,
  type LibrarySort,
  type PublicationCard,
} from "@/lib/school-library";

const BOX = "rounded-2xl border border-line bg-surface p-4 sm:p-6";
const SEARCH_PAGE_SIZE = 50;
/** Pages read for one search before asking whether to go on. */
const SEARCH_PAGES = 5;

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
    <PageShell className="space-y-4">
        <PageHeader
          title={t.library.title}
          subtitle={
            school && context!.schools.length === 1 ? school.name : t.library.subtitle
          }
          back={{
            href: "/",
            label: t.lobby.headerBackHomeBtn,
            shortLabel: t.common.homeShort,
          }}
          menu={<UserMenu />}
        />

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
    </PageShell>
  );
}

function SchoolGames({ uid, schoolId }: { uid: string; schoolId: string }) {
  const { t, locale } = useLocale();
  const [sort, setSort] = useState<LibrarySort>("recent");
  const [filters, setFilters] = useState<LibraryFilters>(NO_FILTERS);
  const [budget, setBudget] = useState(SEARCH_PAGES);
  const request = useRef(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reporting, setReporting] = useState<PublicationCard | null>(null);

  useEffect(() => {
    void checkIsAdmin(uid)
      .then(setIsAdmin)
      .catch(() => setIsAdmin(false));
  }, [uid]);
  const searching = hasFilters(filters);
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
    if (busy) return;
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
    if (busy) return;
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
    async (after: QueryDocumentSnapshot | null, size = LIBRARY_PAGE_SIZE) => {
      const current = ++request.current;
      setStatus("loading");
      try {
        const page = await listPublications(schoolId, after, { sort, size });
        // A newer request (such as a change of order) makes this one stale.
        if (current !== request.current) return;
        setItems((previous) =>
          after
            ? [
                ...previous,
                // A total that changed between pages could bring a game twice.
                ...page.items.filter(
                  (item) => !previous.some((p) => p.publicationId === item.publicationId),
                ),
              ]
            : page.items,
        );
        setCursor(page.cursor);
        setStatus("ready");
      } catch {
        if (current === request.current) setStatus("failed");
      }
    },
    [schoolId, sort],
  );

  useEffect(() => {
    setItems([]);
    setCursor(null);
    setBudget(SEARCH_PAGES);
    void load(null);
  }, [load]);

  const visible = searching ? items.filter((item) => matchesFilters(item, filters)) : items;

  // The database cannot search, so keep reading until there is a screenful.
  useEffect(() => {
    if (searching && status === "ready" && cursor && budget > 0 && visible.length < LIBRARY_PAGE_SIZE) {
      setBudget((left) => left - 1);
      void load(cursor, SEARCH_PAGE_SIZE);
    }
  }, [searching, status, cursor, budget, visible.length, load]);

  const filter = (key: keyof LibraryFilters) => (value: string) => {
    setBudget(SEARCH_PAGES);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  async function retire(card: PublicationCard) {
    setBusy(true);
    try {
      // The administrator also closes the reports about it.
      await (isAdmin ? retireReported : retirePublication)(schoolId, card.publicationId);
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["title", t.library.searchTitle],
            ["subject", t.library.filterSubject],
            ["bncc", t.library.filterBncc],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label}>
            {(control) => (
              <input
                {...control}
                type="search"
                value={filters[key]}
                onChange={(e) => filter(key)(e.target.value)}
              />
            )}
          </Field>
        ))}
        <Field label={t.library.filterGrade}>
          {(control) => (
            <select {...control} value={filters.gradeId} onChange={(e) => filter("gradeId")(e.target.value)}>
              <option value="">{t.library.allGrades}</option>
              {GRADE_LEVELS.map((grade) => (
                <option key={grade.id} value={grade.id}>
                  {gradeOptionLabel(grade, locale)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t.library.sort}>
          {(control) => (
            <select {...control} value={sort} onChange={(e) => setSort(e.target.value as LibrarySort)}>
              <option value="recent">{t.library.sortRecent}</option>
              <option value="used">{t.library.sortUsed}</option>
              <option value="liked">{t.library.sortLiked}</option>
            </select>
          )}
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="empty:hidden">
          {status === "loading"
            ? t.common.loading
            : [
                notice,
                searching
                  ? formatMessage(cursor ? t.library.searched : t.library.searchedAll, {
                      found: visible.length,
                      count: items.length,
                    })
                  : items.length > 0
                    ? formatMessage(t.library.shown, { count: items.length })
                    : "",
              ]
                .filter(Boolean)
                .join(" ")}
        </p>
        {searching && (
          <GameButton
            variant="ghost"
            size="sm"
            onClick={() => {
              setFilters(NO_FILTERS);
              setBudget(SEARCH_PAGES);
            }}
          >
            {t.library.clearFilters}
          </GameButton>
        )}
      </div>

      {status === "ready" && items.length === 0 && !searching && (
        <div className={BOX}>
          <h2 className="font-bold">{t.library.emptyTitle}</h2>
          <p className="mb-3 mt-1">{t.library.emptyBody}</p>
          <GameButton variant="primary" href="/">
            {t.library.goToDecks}
          </GameButton>
        </div>
      )}

      {status === "ready" && searching && visible.length === 0 && !cursor && (
        <div className={BOX}>
          <h2 className="font-bold">{t.library.emptySearchTitle}</h2>
          <p className="mb-3 mt-1">{t.library.emptySearchBody}</p>
          <GameButton
            variant="secondary"
            onClick={() => {
              setFilters(NO_FILTERS);
              setBudget(SEARCH_PAGES);
            }}
          >
            {t.library.clearFilters}
          </GameButton>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {visible.map((card) => (
          <li key={card.publicationId} className={`flex flex-col gap-2 ${BOX}`}>
            <h2 className="break-words font-bold">{card.title}</h2>
            <p className="text-sm text-content-muted">{meta(card)}</p>
            <div className="text-sm">{authorLines(card)}</div>
            <p className="text-sm text-content-muted">
              {formatMessage(t.library.useCount, { count: card.useCount })} ·{" "}
              {formatMessage(t.library.likeCount, { count: card.likeCount })}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              <GameButton
                variant="primary"
                size="sm"
                aria-disabled={busy || undefined}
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
                  aria-disabled={busy || undefined}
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
              {card.authorUid !== uid && (
                <LikeButton
                  schoolId={schoolId}
                  card={card}
                  uid={uid}
                  onTotal={(likeCount) =>
                    setItems((current) =>
                      current.map((c) =>
                        c.publicationId === card.publicationId ? { ...c, likeCount } : c,
                      ),
                    )
                  }
                  onError={() => setNotice(t.library.genericError)}
                />
              )}
              {card.authorUid !== uid && (
                <GameButton
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(t.library.reportAria, { title: card.title })}
                  onClick={() => setReporting(card)}
                >
                  {t.library.reportBtn}
                </GameButton>
              )}
              {(card.authorUid === uid || isAdmin) && (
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
      {status === "ready" && cursor && !searching && (
        <GameButton variant="secondary" onClick={() => void load(cursor)}>
          {t.library.loadMore}
        </GameButton>
      )}
      {status === "ready" && cursor && searching && (budget === 0 || visible.length >= LIBRARY_PAGE_SIZE) && (
        <GameButton
          variant="secondary"
          onClick={() =>
            budget === 0 ? setBudget(SEARCH_PAGES) : void load(cursor, SEARCH_PAGE_SIZE)
          }
        >
          {t.library.searchMore}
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

      {reporting && (
        <ReportDialog
          uid={uid}
          schoolId={schoolId}
          publicationId={reporting.publicationId}
          title={reporting.title}
          onClose={() => setReporting(null)}
          onSent={() => {
            setNotice(t.library.reportSent);
            setReporting(null);
          }}
        />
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
        {retiring?.authorUid === uid ? t.library.retireBody : t.library.adminRetireBody}
      </ConfirmDialog>
    </section>
  );
}

export function PreviewDialog({
  schoolId,
  card,
  onClose,
  children,
}: {
  schoolId: string;
  card: Pick<PublicationCard, "publicationId" | "title">;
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
