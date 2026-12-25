import type { CSSProperties, ReactNode } from "react";
import { AlertTriangleIcon } from "../game/GameIcons";
import { WifiIcon, WifiOffIcon } from "./UiIcons";

/** `page` fills the screen, `card` is a section, `inline` sits inside a card. */
type StateLayout = "page" | "card" | "inline";

function StateShell({
  layout,
  dashed = false,
  role,
  footer,
  children,
}: {
  layout: StateLayout;
  dashed?: boolean;
  role?: "alert" | "status";
  footer?: ReactNode;
  children: ReactNode;
}) {
  if (layout === "inline") {
    return (
      <div role={role} className="flex flex-col items-center px-3 py-6 text-center">
        {children}
      </div>
    );
  }
  const card = (
    <div
      role={role}
      className={`flex w-full flex-col items-center justify-center rounded-card border bg-surface p-6 text-center text-content sm:p-8 ${
        dashed ? "border-dashed border-line-control" : "border-line shadow-card"
      }`}
    >
      {children}
    </div>
  );
  if (layout === "card") return card;
  return (
    <main id="main" className="mobile-safe-shell mx-auto flex min-h-dvh max-w-page-focus flex-col items-center justify-center">
      {card}
      {footer && <div className="mt-4">{footer}</div>}
    </main>
  );
}

/** The one progress ring. Give it a `label` unless nearby text already says it. */
export function Spinner({
  label,
  size = 40,
  inherit = false,
  className = "",
}: {
  label?: string;
  size?: number;
  /** Use the text color, for buttons and colored notices. */
  inherit?: boolean;
  className?: string;
}) {
  const style = {
    "--size": `${size}px`,
    "--thickness": `${Math.max(2, Math.round(size / 10))}px`,
    ...(inherit
      ? { "--spinner-color": "currentColor", "--track-color": "transparent" }
      : {}),
  } as CSSProperties;
  return (
    <progress
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`loading-spinner shrink-0 ${className}`}
      style={style}
    />
  );
}

/**
 * Waiting for data. The space is reserved at once and the content only shows
 * after 300ms (`state-delayed` in globals.css), so quick answers never flash.
 */
export function LoadingState({
  label,
  detail,
  layout = "card",
  footer,
}: {
  label: string;
  detail?: ReactNode;
  /** Below the content, on `page` only. */
  footer?: ReactNode;
  layout?: StateLayout;
}) {
  const content = (
    <div role="status" className="state-delayed flex flex-col items-center text-center">
      <Spinner />
      <p className="mt-3 text-sm font-semibold text-content-muted">{label}</p>
      {detail && <p className="mt-1 text-sm text-content-muted">{detail}</p>}
    </div>
  );
  if (layout === "page") {
    return (
      <main id="main" className="mobile-safe-shell flex min-h-dvh flex-col items-center justify-center">
        {content}
        {footer && <div className="mt-4">{footer}</div>}
      </main>
    );
  }
  return <StateShell layout={layout}>{content}</StateShell>;
}

interface MessageStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  /** One or two `GameButton`, main action last. */
  actions?: ReactNode;
  layout?: StateLayout;
  /** Below the card, on `page` only: a discreet extra such as preferences. */
  footer?: ReactNode;
  /** Defaults to `h1` on a full page and `h2` elsewhere. */
  heading?: "h1" | "h2" | "h3";
}

function MessageBody({
  title,
  description,
  icon,
  actions,
  layout,
  heading,
}: MessageStateProps) {
  const Heading = heading ?? (layout === "page" ? "h1" : "h2");
  return (
    <>
      {icon && <span className="mb-2">{icon}</span>}
      <Heading
        className={`font-bold ${layout === "page" ? "text-xl" : "text-base"}`}
      >
        {title}
      </Heading>
      {description && (
        <div className="mt-1 max-w-md text-sm text-content-muted">
          {description}
        </div>
      )}
      {actions && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actions}
        </div>
      )}
    </>
  );
}

/** Nothing to show yet: say what will appear here and the next step. */
export function EmptyState({
  layout = "card",
  footer,
  ...props
}: MessageStateProps) {
  return (
    <StateShell layout={layout} dashed={layout === "card"} footer={footer}>
      <MessageBody
        {...props}
        layout={layout}
        icon={
          props.icon && <span className="text-content-muted">{props.icon}</span>
        }
      />
    </StateShell>
  );
}

/** Something failed: `actions` is required so nobody gets stuck. */
export function ErrorState({
  layout = "card",
  footer,
  ...props
}: MessageStateProps & { actions: ReactNode }) {
  return (
    <StateShell layout={layout} role="alert" footer={footer}>
      <MessageBody
        {...props}
        layout={layout}
        icon={
          <AlertTriangleIcon className="h-6 w-6 text-red-700 dark:text-red-400" />
        }
      />
    </StateShell>
  );
}

const NOTICE_CLASS = {
  lost: "border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100",
  restored:
    "border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100",
} as const;

/** Connection lost or back, for live screens. See `useConnectionNotice`. */
export function ConnectionNotice({
  state,
  live = true,
  children,
}: {
  /** False when the notice sits inside a region that already announces it. */
  live?: boolean;
  state: "lost" | "restored";
  children: ReactNode;
}) {
  const Icon = state === "lost" ? WifiOffIcon : WifiIcon;
  return (
    <p
      role={live ? "status" : undefined}
      className={`flex items-center justify-center gap-2 rounded-control border px-3 py-2 text-center text-sm font-bold ${NOTICE_CLASS[state]}`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
