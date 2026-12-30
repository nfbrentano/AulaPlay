"use client";

import { useLocale } from "@/components/LocaleProvider";
import {
  DownloadIcon,
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  RotateCcwIcon,
} from "@/components/ui";
import {
  buildMonthlyUsageCsv,
  type AiUsageType,
  type MonthlyAiUsageSummary,
} from "@/lib/ai-usage-firestore";
import { formatMessage } from "@/lib/i18n";

export function AdminAiUsagePanel({
  month,
  onMonthChange,
  summary,
  loading,
  loadFailed,
  onReload,
}: {
  month: string;
  onMonthChange: (nextMonth: string) => void;
  summary: MonthlyAiUsageSummary | null;
  loading: boolean;
  loadFailed: boolean;
  onReload: () => void;
}) {
  const { formatNumber, t } = useLocale();

  function usageTypeLabel(usageType: AiUsageType): string {
    return t.adminAiUsage.usageTypes[usageType] ?? usageType;
  }

  function handleExportCsv() {
    if (!summary) return;
    const csv = buildMonthlyUsageCsv(summary, {
      headers: t.adminAiUsage.csvHeaders,
      outsideSchoolsLabel: t.adminAiUsage.outsideSchoolsTitle,
      originSchool: t.adminAiUsage.originSchool,
      originTeacher: t.adminAiUsage.originTeacher,
      originGeneral: t.adminAiUsage.originGeneral,
    });
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aulaplay-consumo-ia-${summary.month}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const hasAnyUsage = Boolean(summary && summary.totals.uses > 0);

  return (
    <div className="space-y-6">
      <section className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-content">
              {t.adminAiUsage.title}
            </h2>
            <p className="mt-1 text-xs text-content-muted">
              {t.adminAiUsage.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field id="ai-usage-month" label={t.adminAiUsage.monthLabel}>
              {(control) => (
                <input
                  {...control}
                  type="month"
                  value={month}
                  onChange={(e) => {
                    if (/^\d{4}-\d{2}$/.test(e.target.value)) {
                      onMonthChange(e.target.value);
                    }
                  }}
                />
              )}
            </Field>
            <GameButton
              variant="secondary"
              leftIcon={<RotateCcwIcon />}
              onClick={onReload}
            >
              {t.adminAiUsage.reloadBtn}
            </GameButton>
            <GameButton
              variant="primary"
              leftIcon={<DownloadIcon />}
              disabled={!summary || loading}
              onClick={handleExportCsv}
            >
              {t.adminAiUsage.exportCsvBtn}
            </GameButton>
          </div>
        </div>

        <p
          role="note"
          className="mt-4 rounded-control border border-line bg-page p-3 text-xs text-content-muted"
        >
          {t.adminAiUsage.disclaimer}
        </p>

        {summary && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.totalUsesLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.totals.uses)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.totalTokensLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.totals.totalTokens)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.inputTokensLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.totals.inputTokens)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.outputTokensLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.totals.outputTokens)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.diagramsSvgLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.imageTotals.diagramUses)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.imagesRasterLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.imageTotals.imageUses)}
              </p>
            </div>
            <div className="rounded-card border border-line bg-page p-3.5">
              <p className="text-xs font-semibold text-content-muted">
                {t.adminAiUsage.imageTokensLabel}
              </p>
              <p className="mt-1 text-2xl font-bold text-content">
                {formatNumber(summary.imageTotals.imageOutputTokens)}
              </p>
            </div>
          </div>
        )}
      </section>

      {loading ? (
        <LoadingState label={t.common.loading} />
      ) : loadFailed ? (
        <ErrorState
          title={t.adminAiUsage.loadError}
          description={t.errors.checkConnection}
          actions={
            <GameButton
              variant="secondary"
              leftIcon={<RotateCcwIcon />}
              onClick={onReload}
            >
              {t.common.retry}
            </GameButton>
          }
        />
      ) : !summary || !hasAnyUsage ? (
        <EmptyState
          title={t.adminAiUsage.emptyTitle}
          description={t.adminAiUsage.emptyHint}
        />
      ) : (
        <div className="space-y-4">
          {summary.schools.map((school) => (
            <section
              key={school.schoolId}
              className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-content">
                    {school.schoolName}
                  </h3>
                  {school.alertLevel === "limit_100" && (
                    <span className="rounded-pill bg-danger px-2.5 py-0.5 text-xs font-bold text-on-danger">
                      {t.adminAiUsage.badgeLimit100}
                    </span>
                  )}
                  {school.alertLevel === "warning_80" && (
                    <span className="rounded-pill bg-warning px-2.5 py-0.5 text-xs font-bold text-on-warning">
                      {t.adminAiUsage.badgeWarning80}
                    </span>
                  )}
                  {school.imageAlertLevel === "limit_100" && (
                    <span className="rounded-pill bg-danger px-2.5 py-0.5 text-xs font-bold text-on-danger">
                      {t.adminAiUsage.badgeImageLimit100}
                    </span>
                  )}
                  {school.imageAlertLevel === "warning_80" && (
                    <span className="rounded-pill bg-warning px-2.5 py-0.5 text-xs font-bold text-on-warning">
                      {t.adminAiUsage.badgeImageWarning80}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-content-muted">
                  {school.monthlyAiLimitUses
                    ? formatMessage(t.adminAiUsage.limitProgress, {
                        uses: formatNumber(school.uses),
                        limit: formatNumber(school.monthlyAiLimitUses),
                        percent: school.percentOfLimit ?? 0,
                      })
                    : `${formatNumber(school.uses)} ${t.adminAiUsage.totalUsesLabel.toLowerCase()} · ${t.adminAiUsage.noLimitSet}`}
                  {school.monthlyAiImageLimit
                    ? ` · ${formatMessage(t.adminAiUsage.imageLimitProgress, {
                        uses: formatNumber(school.imageUses),
                        limit: formatNumber(school.monthlyAiImageLimit),
                        percent: school.imagePercentOfLimit ?? 0,
                      })}`
                    : school.imageUses > 0 || school.diagramUses > 0
                      ? ` · ${formatNumber(school.diagramUses)} SVG / ${formatNumber(school.imageUses)} raster`
                      : ""}
                  {" · "}
                  {formatNumber(school.inputTokens + school.outputTokens)} tokens
                </div>
              </div>

              {school.uses > 0 && (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-content-muted">
                      {t.adminAiUsage.byTeacherTitle}
                    </h4>
                    <ul className="mt-2 divide-y divide-line">
                      {school.byTeacher.map((row) => (
                        <li
                          key={row.teacherUid}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-content">
                              {row.teacherName}
                            </p>
                            {row.teacherEmail && (
                              <p className="truncate text-content-muted">
                                {row.teacherEmail}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-content-muted">
                            {formatMessage(t.adminAiUsage.teacherRowMeta, {
                              uses: formatNumber(row.uses),
                              input: formatNumber(row.inputTokens),
                              output: formatNumber(row.outputTokens),
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-content-muted">
                      {t.adminAiUsage.byTypeTitle}
                    </h4>
                    <ul className="mt-2 divide-y divide-line">
                      {school.byUsageType.map((row) => (
                        <li
                          key={row.usageType}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                        >
                          <span className="font-semibold text-content">
                            {usageTypeLabel(row.usageType)}
                          </span>
                          <span className="font-mono text-content-muted">
                            {formatMessage(t.adminAiUsage.teacherRowMeta, {
                              uses: formatNumber(row.uses),
                              input: formatNumber(row.inputTokens),
                              output: formatNumber(row.outputTokens),
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          ))}

          {summary.outsideSchools.uses > 0 && (
            <section className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div>
                  <h3 className="text-base font-bold text-content">
                    {t.adminAiUsage.outsideSchoolsTitle}
                  </h3>
                  <p className="text-xs text-content-muted">
                    {t.adminAiUsage.outsideSchoolsSubtitle}
                  </p>
                </div>
                <div className="text-xs font-semibold text-content-muted">
                  {formatNumber(summary.outsideSchools.uses)} ·{" "}
                  {formatNumber(
                    summary.outsideSchools.inputTokens +
                      summary.outsideSchools.outputTokens,
                  )}{" "}
                  tokens
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-content-muted">
                    {t.adminAiUsage.byTeacherTitle}
                  </h4>
                  <ul className="mt-2 divide-y divide-line">
                    {summary.outsideSchools.byTeacher.map((row) => (
                      <li
                        key={`${row.teacherUid}-${row.scopeType ?? "all"}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-content">
                            {row.teacherName}{" "}
                            <span className="ml-1 rounded-pill border border-line bg-page px-2 py-0.5 font-normal text-content-muted">
                              {row.scopeType === "teacher"
                                ? t.adminAiUsage.originTeacher
                                : t.adminAiUsage.originGeneral}
                            </span>
                          </p>
                          {row.teacherEmail && (
                            <p className="truncate text-content-muted">
                              {row.teacherEmail}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-content-muted">
                          {formatMessage(t.adminAiUsage.teacherRowMeta, {
                            uses: formatNumber(row.uses),
                            input: formatNumber(row.inputTokens),
                            output: formatNumber(row.outputTokens),
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-content-muted">
                    {t.adminAiUsage.byTypeTitle}
                  </h4>
                  <ul className="mt-2 divide-y divide-line">
                    {summary.outsideSchools.byUsageType.map((row) => (
                      <li
                        key={row.usageType}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <span className="font-semibold text-content">
                          {usageTypeLabel(row.usageType)}
                        </span>
                        <span className="font-mono text-content-muted">
                          {formatMessage(t.adminAiUsage.teacherRowMeta, {
                            uses: formatNumber(row.uses),
                            input: formatNumber(row.inputTokens),
                            output: formatNumber(row.outputTokens),
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
