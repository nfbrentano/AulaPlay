"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { Dialog, Field, GameButton } from "@/components/ui";
import {
  REPORT_REASONS,
  reportProblem,
  type ReportReason,
} from "@/lib/library-moderation";

export function ReportDialog({
  uid,
  schoolId,
  publicationId,
  title,
  onSent,
  onClose,
}: {
  uid: string;
  schoolId: string;
  publicationId: string;
  title: string;
  onSent: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const [reason, setReason] = useState<ReportReason>("wrong");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function send() {
    setBusy(true);
    setFailed(false);
    try {
      await reportProblem({ uid, schoolId, publicationId, title, reason });
      onSent();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      size="sm"
      title={t.library.reportTitle}
      subtitle={title}
      footer={
        <>
          <GameButton variant="secondary" disabled={busy} onClick={onClose}>
            {t.common.cancel}
          </GameButton>
          <GameButton variant="primary" loading={busy} onClick={() => void send()}>
            {t.library.sendReport}
          </GameButton>
        </>
      }
    >
      {failed && <p role="alert">{t.library.genericError}</p>}
      <Field label={t.library.reason}>
        {(control) => (
          <select
            {...control}
            value={reason}
            onChange={(e) => setReason(e.target.value as ReportReason)}
          >
            {REPORT_REASONS.map((value) => (
              <option key={value} value={value}>
                {t.library.reasons[value]}
              </option>
            ))}
          </select>
        )}
      </Field>
    </Dialog>
  );
}
