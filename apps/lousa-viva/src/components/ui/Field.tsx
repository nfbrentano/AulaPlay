"use client";

import { useId, type ReactNode } from "react";

/** Shared look of text inputs, selects and textareas (16px text avoids the iOS focus zoom). */
export const FIELD_CONTROL_CLASS =
  "block min-h-[44px] w-full min-w-0 rounded-control border border-line-control bg-surface px-3 py-2 text-base text-content placeholder:text-content-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-[invalid=true]:border-2 aria-[invalid=true]:border-danger [&[readonly]]:bg-page [&[readonly]]:text-content-muted";

export interface FieldControlProps {
  id: string;
  className: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

interface FieldProps {
  label: ReactNode;
  /** Keeps the label for screen readers only, when the context already names the field. */
  labelHidden?: boolean;
  /** Extra action on the label row, such as "forgot password". */
  labelAction?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Label, control, hint and error tied together by `id` and `aria-describedby`.
 * Spread the received props on the control: `{(control) => <input {...control} />}`.
 */
export function Field({
  label,
  labelHidden = false,
  labelAction,
  hint,
  error,
  id,
  className = "",
  children,
}: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(" ");

  const labelElement = (
    <label
      htmlFor={controlId}
      className={
        labelHidden ? "sr-only" : "block text-sm font-semibold text-content"
      }
    >
      {label}
    </label>
  );

  return (
    <div className={className}>
      {labelAction ? (
        <div className="flex items-center justify-between gap-2">
          {labelElement}
          {labelAction}
        </div>
      ) : (
        labelElement
      )}
      <div className={labelHidden ? undefined : "mt-1.5"}>
        {children({
          id: controlId,
          className: FIELD_CONTROL_CLASS,
          ...(describedBy ? { "aria-describedby": describedBy } : {}),
          ...(error ? { "aria-invalid": true as const } : {}),
        })}
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-sm font-semibold text-red-700 dark:text-red-300"
        >
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-content-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
