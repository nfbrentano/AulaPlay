"use client";

import { useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import {
  ATTENTION_THRESHOLD_PERCENT,
  type BnccEvolutionPoint,
  type BnccEvolutionSeries,
  type BnccEvolutionSessionTick,
} from "@/lib/pedagogical-report";

interface BnccEvolutionChartProps {
  sessions: BnccEvolutionSessionTick[];
  series: BnccEvolutionSeries[];
}

interface ActivePointDetail {
  bnccCode: string;
  color: string;
  point: BnccEvolutionPoint;
}

const SVG_WIDTH = 800;
const SVG_HEIGHT = 340;
const PAD_LEFT = 54;
const PAD_RIGHT = 28;
const PAD_TOP = 24;
const PAD_BOTTOM = 54;
const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

const Y_TICKS = [0, 25, 50, 75, 100] as const;

function xForSession(index: number, total: number): number {
  if (total <= 1) {
    return PAD_LEFT + PLOT_WIDTH / 2;
  }
  return PAD_LEFT + (index / (total - 1)) * PLOT_WIDTH;
}

function yForPercent(pct: number): number {
  const clamped = Math.max(0, Math.min(100, pct));
  return PAD_TOP + PLOT_HEIGHT - (clamped / 100) * PLOT_HEIGHT;
}

export function BnccEvolutionChart({
  sessions,
  series,
}: BnccEvolutionChartProps) {
  const { t, formatDate } = useLocale();
  const [activeDetail, setActiveDetail] = useState<ActivePointDetail | null>(
    null,
  );

  const totalSessions = sessions.length;
  const labelStride =
    totalSessions <= 8 ? 1 : Math.ceil(totalSessions / 8);
  const targetY = yForPercent(ATTENTION_THRESHOLD_PERCENT);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-950/60">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="group"
          aria-label={t.bnccChart.svgAria}
          className="h-auto w-full select-none"
        >
          {/* Horizontal grid lines & Y-axis labels */}
          {Y_TICKS.map((tick) => {
            const y = yForPercent(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth={1}
                />
                <text
                  x={PAD_LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-xs font-medium dark:fill-slate-400"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* 70% mastery reference line */}
          <line
            x1={PAD_LEFT}
            y1={targetY}
            x2={SVG_WIDTH - PAD_RIGHT}
            y2={targetY}
            stroke="var(--color-success-graphic)"
            strokeWidth={1.5}
            strokeDasharray="5 5"
            opacity={0.75}
          />
          <text
            x={SVG_WIDTH - PAD_RIGHT}
            y={targetY - 6}
            textAnchor="end"
            className="fill-emerald-700 text-xs font-semibold dark:fill-emerald-400"
          >
            {formatMessage(t.bnccChart.targetLabel, {
              target: ATTENTION_THRESHOLD_PERCENT,
            })}
          </text>

          {/* X-axis baseline & session date ticks */}
          <line
            x1={PAD_LEFT}
            y1={PAD_TOP + PLOT_HEIGHT}
            x2={SVG_WIDTH - PAD_RIGHT}
            y2={PAD_TOP + PLOT_HEIGHT}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1.5}
          />

          {sessions.map((tick, idx) => {
            const showLabel =
              idx === 0 ||
              idx === totalSessions - 1 ||
              idx % labelStride === 0;
            if (!showLabel) return null;
            const x = xForSession(idx, totalSessions);
            return (
              <g key={tick.sessionId}>
                <line
                  x1={x}
                  y1={PAD_TOP + PLOT_HEIGHT}
                  x2={x}
                  y2={PAD_TOP + PLOT_HEIGHT + 5}
                  className="stroke-slate-400 dark:stroke-slate-600"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={PAD_TOP + PLOT_HEIGHT + 20}
                  textAnchor="middle"
                  className="fill-slate-600 text-xs font-medium dark:fill-slate-400"
                >
                  {tick.dateLabel}
                </text>
              </g>
            );
          })}

          {/* Lines and interactive data points per BNCC series */}
          {series.map((item) => {
            const polylinePoints = item.points
              .map(
                (pt) =>
                  `${xForSession(pt.sessionIndex, totalSessions).toFixed(1)},${yForPercent(pt.accuracyPercent).toFixed(1)}`,
              )
              .join(" ");

            return (
              <g key={item.bnccCode}>
                {item.points.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke={item.color}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}
                {item.points.map((pt) => {
                  const cx = xForSession(pt.sessionIndex, totalSessions);
                  const cy = yForPercent(pt.accuracyPercent);
                  const isActive =
                    activeDetail?.bnccCode === item.bnccCode &&
                    activeDetail.point.sessionId === pt.sessionId;

                  return (
                    <circle
                      key={`${item.bnccCode}-${pt.sessionId}`}
                      cx={cx}
                      cy={cy}
                      r={isActive ? 7 : 5}
                      fill={item.color}
                      stroke="white"
                      strokeWidth={2}
                      tabIndex={0}
                      role="button"
                      aria-label={formatMessage(t.bnccChart.pointAria, {
                        code: item.bnccCode,
                        date: pt.dateLabel,
                        title: pt.sessionTitle,
                        percent: pt.accuracyPercent,
                      })}
                      className="cursor-pointer focus:stroke-slate-900 dark:focus:stroke-white"
                      onMouseEnter={() =>
                        setActiveDetail({
                          bnccCode: item.bnccCode,
                          color: item.color,
                          point: pt,
                        })
                      }
                      onFocus={() =>
                        setActiveDetail({
                          bnccCode: item.bnccCode,
                          color: item.color,
                          point: pt,
                        })
                      }
                      onClick={() =>
                        setActiveDetail({
                          bnccCode: item.bnccCode,
                          color: item.color,
                          point: pt,
                        })
                      }
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>

        <div
          aria-live="polite"
          className="mt-2 flex min-h-[28px] flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300"
        >
          {activeDetail ? (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeDetail.color }}
                aria-hidden="true"
              />
              <strong className="font-bold text-slate-900 dark:text-slate-100">
                {activeDetail.bnccCode}
              </strong>
              <span>· {activeDetail.point.sessionTitle}</span>
              <span>
                ·{" "}
                {activeDetail.point.dateIso
                  ? formatDate(activeDetail.point.dateIso)
                  : activeDetail.point.dateLabel}
              </span>
              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                {formatMessage(t.bnccChart.accuracyDetail, {
                  percent: activeDetail.point.accuracyPercent,
                })}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {formatMessage(t.bnccChart.questionCountParen, {
                  count: activeDetail.point.questionCount,
                })}
              </span>
            </div>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              {t.bnccChart.hoverHint}
            </span>
          )}
        </div>
      </div>

      <table className="visually-hidden">
        <caption>{t.bnccChart.svgAria}</caption>
        <tbody>
          {series.flatMap((item) =>
            item.points.map((pt) => (
              <tr key={`${item.bnccCode}-${pt.sessionId}`}>
                <td>
                  {formatMessage(t.bnccChart.pointAria, {
                    code: item.bnccCode,
                    date: pt.dateLabel,
                    title: pt.sessionTitle,
                    percent: pt.accuracyPercent,
                  })}
                </td>
              </tr>
            )),
          )}
        </tbody>
      </table>

      {/* Legend */}
      <ul
        role="list"
        aria-label={t.bnccChart.legendAria}
        className="flex flex-wrap gap-2.5"
      >
        {series.map((item) => {
          const deltaLabel =
            item.points.length < 2
              ? t.bnccChart.singleSession
              : item.deltaPercent > 0
                ? `+${item.deltaPercent}%`
                : `${item.deltaPercent}%`;
          const deltaTone =
            item.points.length < 2
              ? "text-slate-500 dark:text-slate-400"
              : item.deltaPercent > 0
                ? "text-emerald-700 dark:text-emerald-300"
                : item.deltaPercent < 0
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-slate-600 dark:text-slate-400";

          return (
            <li
              key={item.bnccCode}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {item.bnccCode}
              </span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {item.latestAccuracyPercent}%
              </span>
              <span className={`font-semibold ${deltaTone}`}>
                ({deltaLabel})
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
