"use client";

import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";
import { PreviewDialog } from "@/components/LibraryClient";
import { useLocale } from "@/components/LocaleProvider";
import { ConfirmDialog, Field, GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  closeReport,
  listReports,
  retireReported,
  type LibraryReport,
} from "@/lib/library-moderation";
import { listPublications, type PublicationCard } from "@/lib/school-library";
import type { SchoolRecord } from "@/lib/schools-firestore";

const BOX = "rounded-2xl border border-line bg-surface p-4 sm:p-6";

interface Target {
  schoolId: string;
  publicationId: string;
  title: string;
}

/** Reports to act on, and every school's games for when nobody reported. */
export function AdminLibraryPanel({
  schools,
  onError,
  onSuccess,
}: {
  schools: SchoolRecord[];
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}) {
  const { t } = useLocale();
  const [reports, setReports] = useState<LibraryReport[]>([]);
  const [reportCursor, setReportCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [schoolId, setSchoolId] = useState("");
  const [games, setGames] = useState<PublicationCard[]>([]);
  const [gameCursor, setGameCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [preview, setPreview] = useState<Target | null>(null);
  const [retiring, setRetiring] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);

  const schoolName = (id: string) =>
    schools.find((s) => s.schoolId === id)?.name ?? id;

  const loadReports = useCallback(
    async (after: QueryDocumentSnapshot | null) => {
      try {
        const page = await listReports(after);
        setReports((current) => (after ? [...current, ...page.items] : page.items));
        setReportCursor(page.cursor);
      } catch {
        onError(t.library.loadError);
      }
    },
    [onError, t.library.loadError],
  );

  useEffect(() => {
    void loadReports(null);
  }, [loadReports]);

  const loadGames = useCallback(
    async (id: string, after: QueryDocumentSnapshot | null) => {
      try {
        const page = await listPublications(id, after);
        setGames((current) => (after ? [...current, ...page.items] : page.items));
        setGameCursor(page.cursor);
      } catch {
        onError(t.library.loadError);
      }
    },
    [onError, t.library.loadError],
  );

  async function close(report: LibraryReport) {
    setBusy(true);
    try {
      await closeReport(report.reportId);
      setReports((current) => current.filter((r) => r.reportId !== report.reportId));
      onSuccess(t.library.reportClosed);
    } catch {
      onError(t.library.genericError);
    } finally {
      setBusy(false);
    }
  }

  async function retire(target: Target) {
    setBusy(true);
    const same = (item: { publicationId: string }) =>
      item.publicationId === target.publicationId;
    try {
      await retireReported(target.schoolId, target.publicationId);
      setReports((current) =>
        current.filter((r) => !(same(r) && r.schoolId === target.schoolId)),
      );
      if (target.schoolId === schoolId) {
        setGames((current) => current.filter((g) => !same(g)));
      }
      onSuccess(formatMessage(t.library.retiredGame, { title: target.title }));
    } catch {
      onError(t.library.genericError);
    } finally {
      setBusy(false);
      setRetiring(null);
    }
  }

  const actions = (target: Target) => (
    <>
      <GameButton
        variant="secondary"
        accent="indigo"
        size="sm"
        aria-label={formatMessage(t.library.previewAria, { title: target.title })}
        onClick={() => setPreview(target)}
      >
        {t.library.previewBtn}
      </GameButton>
      <GameButton
        variant="danger"
        size="sm"
        disabled={busy}
        aria-label={formatMessage(t.library.retireGameAria, { title: target.title })}
        onClick={() => setRetiring(target)}
      >
        {t.library.retireBtn}
      </GameButton>
    </>
  );

  return (
    <div className="space-y-6 text-content">
      <section className={BOX}>
        <h2 className="text-lg font-bold">{t.library.reportsTitle}</h2>
        {reports.length === 0 && <p className="mt-2">{t.library.noReports}</p>}
        <ul className="mt-3 space-y-3">
          {reports.map((report) => (
            <li key={report.reportId} className="rounded-xl border border-line p-3">
              <p className="font-bold">{report.title}</p>
              <p className="text-sm">
                {schoolName(report.schoolId)} · {t.library.reasons[report.reason]}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {actions(report)}
                <GameButton
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  aria-label={formatMessage(t.library.closeReportAria, { title: report.title })}
                  onClick={() => void close(report)}
                >
                  {t.library.closeReport}
                </GameButton>
              </div>
            </li>
          ))}
        </ul>
        {reportCursor && (
          <GameButton variant="secondary" onClick={() => void loadReports(reportCursor)}>
            {t.library.loadMore}
          </GameButton>
        )}
      </section>

      <section className={BOX}>
        <h2 className="text-lg font-bold">{t.library.published}</h2>
        <Field label={t.library.school}>
          {(control) => (
            <select
              {...control}
              value={schoolId}
              onChange={(e) => {
                setSchoolId(e.target.value);
                setGames([]);
                setGameCursor(null);
                if (e.target.value) void loadGames(e.target.value, null);
              }}
            >
              <option value="">{t.library.chooseSchool}</option>
              {schools.map((school) => (
                <option key={school.schoolId} value={school.schoolId}>
                  {school.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <ul className="mt-3 space-y-3">
          {games.map((game) => (
            <li key={game.publicationId} className="rounded-xl border border-line p-3">
              <p className="font-bold">{game.title}</p>
              <p className="text-sm">
                {formatMessage(t.library.publishedBy, {
                  name: game.authorName ?? t.library.removedAuthor,
                })}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {actions({ schoolId, publicationId: game.publicationId, title: game.title })}
              </div>
            </li>
          ))}
        </ul>
        {gameCursor && (
          <GameButton variant="secondary" onClick={() => void loadGames(schoolId, gameCursor)}>
            {t.library.loadMore}
          </GameButton>
        )}
      </section>

      {preview && (
        <PreviewDialog
          key={`${preview.schoolId}_${preview.publicationId}`}
          schoolId={preview.schoolId}
          card={preview}
          onClose={() => setPreview(null)}
        >
          <p>{schoolName(preview.schoolId)}</p>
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
        {t.library.adminRetireBody}
      </ConfirmDialog>
    </div>
  );
}
