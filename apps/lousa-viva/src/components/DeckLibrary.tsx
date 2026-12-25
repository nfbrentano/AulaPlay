"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { ConfirmDialog, Dialog, GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  countHiddenImages,
  getPublishIssues,
  type PublishIssue,
} from "@/lib/library-publication";
import {
  isLibraryEnabled,
  listMyPublications,
  loadLibraryContext,
  publishDeck,
  retirePublication,
  type LibraryContext,
  type MyPublication,
} from "@/lib/school-library";
import type { SavedTeacherDeck } from "@/lib/teacher-firestore";

const isOutdated = (publication: MyPublication, saved: SavedTeacherDeck) =>
  Date.parse(saved.updatedAtIso) > publication.sourceUpdatedAtMs;

/**
 * Publishing from the saved decks: what each card shows about the library and
 * the window that publishes, updates and retires.
 */
export function useDeckLibrary(uid: string | undefined) {
  const { t } = useLocale();
  const [context, setContext] = useState<LibraryContext | null>(null);
  const [publications, setPublications] = useState<MyPublication[]>([]);
  const [openDeck, setOpenDeck] = useState<SavedTeacherDeck | null>(null);

  const load = useCallback(async () => {
    if (!uid || !isLibraryEnabled()) return;
    const next = await loadLibraryContext(uid);
    setPublications(
      await listMyPublications(uid, next.schools.map((s) => s.schoolId)),
    );
    setContext(next);
  }, [uid]);

  useEffect(() => {
    setContext(null);
    // Without the library the launcher works as before.
    void load().catch(() => {});
  }, [load]);

  const forDeck = (deckId: string) =>
    publications.filter((p) => p.sourceDeckId === deckId);

  function renderDeckExtra(saved: SavedTeacherDeck) {
    if (!context || context.schools.length === 0) return null;
    const published = forDeck(saved.deckId);
    const outdated = published.some((p) => isOutdated(p, saved));
    return (
      <div className="flex flex-wrap items-center gap-2">
        {published.length > 0 && (
          <span className="text-xs font-semibold text-content-muted">
            {outdated ? t.library.unpublishedChanges : t.library.inLibrary}
          </span>
        )}
        <GameButton
          variant="secondary"
          accent="indigo"
          size="sm"
          aria-label={formatMessage(
            outdated ? t.library.updateAria : t.library.publishAria,
            { title: saved.title },
          )}
          onClick={() => setOpenDeck(saved)}
        >
          {outdated
            ? t.library.updateBtn
            : published.length > 0
              ? t.library.manageBtn
              : t.library.publishBtn}
        </GameButton>
      </div>
    );
  }

  const dialog =
    openDeck && context && uid ? (
      <PublishDialog
        key={openDeck.deckId}
        uid={uid}
        saved={openDeck}
        context={context}
        published={forDeck(openDeck.deckId)}
        onChanged={load}
        onClose={() => setOpenDeck(null)}
      />
    ) : null;

  return { renderDeckExtra, dialog };
}

function PublishDialog({
  uid,
  saved,
  context,
  published,
  onChanged,
  onClose,
}: {
  uid: string;
  saved: SavedTeacherDeck;
  context: LibraryContext;
  published: MyPublication[];
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const deck = saved.gameDeck;
  const issues = getPublishIssues(deck);
  const hiddenImages = countHiddenImages(deck);
  const [selected, setSelected] = useState<string[]>(
    published.length === 0 && context.schools.length === 1
      ? [context.schools[0]!.schoolId]
      : [],
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retiring, setRetiring] = useState<MyPublication | null>(null);

  const schoolName = (id: string) =>
    context.schools.find((s) => s.schoolId === id)?.name ?? id;
  const outdated = published.filter((p) => isOutdated(p, saved));
  // "Update" refreshes every school that already has it (and adds the chosen).
  const targets = [
    ...outdated.map((p) => p.schoolId),
    ...selected.filter((id) => !published.some((p) => p.schoolId === id)),
  ];
  const original =
    deck.originalAuthor && deck.originalAuthor.uid !== uid
      ? deck.originalAuthor
      : null;

  const describe = (issue: PublishIssue) =>
    formatMessage(t.library.issues[issue.reason], {
      number: "questionNumber" in issue ? issue.questionNumber : "",
    });

  async function handlePublish() {
    setBusy(true);
    setMessage("");
    try {
      const result = await publishDeck({
        uid,
        authorName: context.authorName,
        deck,
        deckId: saved.deckId,
        deckUpdatedAtIso: saved.updatedAtIso,
        schoolIds: targets,
      });
      setSelected((ids) => ids.filter((id) => result.failed.includes(id)));
      await onChanged();
      setMessage(
        [
          result.published.length > 0 &&
            formatMessage(t.library.publishedIn, {
              schools: result.published.map(schoolName).join(", "),
            }),
          result.failed.length > 0 &&
            formatMessage(t.library.failedIn, {
              schools: result.failed.map(schoolName).join(", "),
            }),
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch {
      setMessage(t.library.genericError);
    } finally {
      setBusy(false);
    }
  }

  async function handleRetire(publication: MyPublication) {
    setBusy(true);
    setMessage("");
    try {
      await retirePublication(publication.schoolId, publication.publicationId);
      await onChanged();
      setMessage(
        formatMessage(t.library.retired, {
          school: schoolName(publication.schoolId),
        }),
      );
    } catch {
      setMessage(t.library.genericError);
    } finally {
      setBusy(false);
      setRetiring(null);
    }
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        busy={busy}
        size="lg"
        title={formatMessage(t.library.dialogTitle, { title: saved.title })}
        footer={
          <>
            <GameButton variant="secondary" disabled={busy} onClick={onClose}>
              {t.common.close}
            </GameButton>
            <GameButton
              variant="primary"
              loading={busy}
              disabled={
                issues.length > 0 || targets.length === 0 || !context.authorName
              }
              onClick={() => void handlePublish()}
            >
              {outdated.length > 0 ? t.library.updateBtn : t.library.publishBtn}
            </GameButton>
          </>
        }
      >
        <p role="status" className="font-semibold empty:hidden">
          {message}
        </p>

        {issues.length > 0 && (
          <div role="alert" className="mb-3 rounded-lg border border-line p-3">
            <p className="font-bold">{t.library.notPublishable}</p>
            <ul className="list-disc pl-5">
              {issues.map((issue, index) => (
                <li key={index}>{describe(issue)}</li>
              ))}
            </ul>
          </div>
        )}
        {!context.authorName && <p role="alert">{t.library.missingName}</p>}

        <fieldset className="mb-3">
          <legend className="font-bold">{t.library.schools}</legend>
          {context.schools.map((school) => {
            const publication = published.find(
              (p) => p.schoolId === school.schoolId,
            );
            return publication ? (
              <div
                key={school.schoolId}
                className="flex min-h-[44px] items-center justify-between gap-2"
              >
                <span>
                  {school.name} ·{" "}
                  {isOutdated(publication, saved)
                    ? t.library.unpublishedChanges
                    : t.library.inLibrary}
                </span>
                <GameButton
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  aria-label={formatMessage(t.library.retireAria, {
                    school: school.name,
                  })}
                  onClick={() => setRetiring(publication)}
                >
                  {t.library.retireBtn}
                </GameButton>
              </div>
            ) : (
              <label
                key={school.schoolId}
                className="flex min-h-[44px] items-center gap-2"
              >
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  disabled={busy}
                  checked={selected.includes(school.schoolId)}
                  onChange={(e) =>
                    setSelected((ids) =>
                      e.target.checked
                        ? [...ids, school.schoolId]
                        : ids.filter((id) => id !== school.schoolId),
                    )
                  }
                />
                {school.name}
              </label>
            );
          })}
        </fieldset>

        <p className="mb-2 rounded-lg border border-line p-3">
          {t.library.notice}
        </p>
        {hiddenImages > 0 && (
          <p className="mb-2 rounded-lg border border-line p-3">
            {formatMessage(t.library.hiddenImages, { count: hiddenImages })}
          </p>
        )}

        <h3 className="mt-3 font-bold">{t.library.previewTitle}</h3>
        <p>
          {[
            deck.title,
            deck.metadata.subject,
            deck.metadata.grade,
            deck.metadata.bnccCodes.join(", "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p>
          {formatMessage(t.library.publishedBy, { name: context.authorName })}
        </p>
        {original && (
          <p>
            {formatMessage(t.library.originalBy, {
              name: original.name ?? t.library.removedAuthor,
            })}
          </p>
        )}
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
      </Dialog>

      <ConfirmDialog
        open={retiring !== null}
        title={formatMessage(t.library.retireTitle, {
          school: retiring ? schoolName(retiring.schoolId) : "",
        })}
        confirmLabel={t.library.retireAction}
        cancelLabel={t.library.keepAction}
        busy={busy}
        onCancel={() => setRetiring(null)}
        onConfirm={() => retiring && void handleRetire(retiring)}
      >
        {t.library.retireBody}
      </ConfirmDialog>
    </>
  );
}
