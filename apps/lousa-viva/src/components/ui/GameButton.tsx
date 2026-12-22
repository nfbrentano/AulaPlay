"use client";

import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  CSSProperties,
  ReactNode,
} from "react";
import Link from "next/link";

export type GameButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "icon";

export type GameButtonSize = "sm" | "md" | "lg";

export type GameButtonAccent =
  | "indigo"
  | "emerald"
  | "amber"
  | "violet"
  | "slate";

export type GameButtonSurface = "app" | "arena";

interface GameButtonSharedProps {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  accent?: GameButtonAccent;
  surface?: GameButtonSurface;
  loading?: boolean;
  pressed?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
  children?: ReactNode;
}

type ButtonModeProps = GameButtonSharedProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof GameButtonSharedProps> & {
    href?: undefined;
  };

type LinkModeProps = GameButtonSharedProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof GameButtonSharedProps> & {
    href: string;
    disabled?: boolean;
  };

export type GameButtonProps = (ButtonModeProps | LinkModeProps) &
  (
    | { variant: "icon"; "aria-label": string }
    | { variant?: Exclude<GameButtonVariant, "icon"> }
  );

const SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: "min-h-[44px] px-3 py-1.5 text-xs gap-1.5",
  md: "min-h-[44px] px-4 py-2 text-sm gap-2",
  lg: "min-h-[48px] px-6 py-3 text-base gap-2",
};

const ICON_SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: "min-h-[44px] min-w-[44px] p-2 text-xs",
  md: "min-h-[44px] min-w-[44px] p-2.5 text-sm",
  lg: "min-h-[48px] min-w-[48px] p-3 text-base",
};

const PRIMARY_ACCENT_CLASSES: Record<GameButtonAccent, string> = {
  indigo:
    "bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-indigo-600",
  emerald:
    "bg-emerald-600 text-white shadow-sm hover:bg-emerald-500 focus-visible:outline-emerald-600",
  amber:
    "bg-amber-500 text-slate-950 shadow-sm hover:bg-amber-400 focus-visible:outline-amber-600",
  violet:
    "bg-violet-600 text-white shadow-sm hover:bg-violet-500 focus-visible:outline-violet-600",
  slate:
    "bg-slate-900 text-white shadow-sm hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 focus-visible:outline-indigo-600",
};

const SECONDARY_APP_ACCENT_CLASSES: Record<GameButtonAccent, string> = {
  indigo:
    "border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70 focus-visible:outline-indigo-600",
  emerald:
    "border-emerald-400 bg-white text-emerald-950 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800 focus-visible:outline-emerald-600",
  amber:
    "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60 focus-visible:outline-amber-600",
  violet:
    "border-violet-300 bg-violet-50 text-violet-950 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-200 dark:hover:bg-violet-900/60 focus-visible:outline-violet-600",
  slate:
    "border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 focus-visible:outline-indigo-600",
};

const SECONDARY_ARENA_CLASSES =
  "border hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-indigo-600";

const GHOST_CLASSES: Record<GameButtonSurface, string> = {
  app: "border border-transparent bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 focus-visible:outline-indigo-600",
  arena:
    "border border-transparent bg-transparent hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-indigo-600",
};

const DANGER_CLASSES =
  "border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-700/80 dark:bg-red-950/70 dark:text-red-200 dark:hover:bg-red-900/70 focus-visible:outline-red-600";

const DANGER_SOLID_CLASSES =
  "bg-red-600 text-white shadow-sm hover:bg-red-500 focus-visible:outline-red-600";

/**
 * Computes standardized class names and arena token styles for `GameButton`
 * (Opção A — Cápsula Limpa Lousa: `rounded-xl`, `touch-target`, `>= 44px` target,
 * `focus-visible` outline and theme-token colors).
 */
export function resolveGameButtonPresentation({
  variant = "secondary",
  size = "md",
  accent = "slate",
  surface = "app",
  pressed = false,
  solidDanger = false,
}: {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  accent?: GameButtonAccent;
  surface?: GameButtonSurface;
  pressed?: boolean;
  solidDanger?: boolean;
}): { className: string; style?: CSSProperties } {
  const base =
    "touch-target inline-flex items-center justify-center rounded-xl font-bold transition select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
  const spacing =
    variant === "icon" ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];

  if (variant === "primary") {
    return {
      className: `${base} ${spacing} ${PRIMARY_ACCENT_CLASSES[accent]}`,
    };
  }

  if (variant === "danger") {
    return {
      className: `${base} ${spacing} ${
        solidDanger ? DANGER_SOLID_CLASSES : DANGER_CLASSES
      }`,
    };
  }

  if (variant === "ghost") {
    return {
      className: `${base} ${spacing} ${GHOST_CLASSES[surface]}`,
      ...(surface === "arena" ? { style: { color: "var(--arena-text)" } } : {}),
    };
  }

  if (variant === "icon") {
    if (surface === "arena") {
      return {
        className: `${base} ${spacing} ${SECONDARY_ARENA_CLASSES}`,
        style: {
          backgroundColor: "var(--arena-surface)",
          borderColor: "var(--arena-border)",
          color: "var(--arena-text)",
        },
      };
    }
    return {
      className: `${base} ${spacing} border ${SECONDARY_APP_ACCENT_CLASSES[accent]}`,
    };
  }

  if (pressed) {
    return {
      className: `${base} ${spacing} ${PRIMARY_ACCENT_CLASSES[accent === "slate" ? "indigo" : accent]}`,
    };
  }

  if (surface === "arena") {
    return {
      className: `${base} ${spacing} ${SECONDARY_ARENA_CLASSES}`,
      style: {
        backgroundColor: "var(--arena-surface)",
        borderColor: "var(--arena-border)",
        color: "var(--arena-text)",
      },
    };
  }

  return {
    className: `${base} ${spacing} border ${SECONDARY_APP_ACCENT_CLASSES[accent]}`,
  };
}

/**
 * Unified button and link-button primitive for AulaPlay (`primary`, `secondary`,
 * `ghost`, `danger`, and `icon` variants; `sm`, `md`, `lg` sizes; `loading` and
 * `disabled` states; `>= 44px` hit target on all devices).
 */
export function GameButton(
  props: GameButtonProps & { solidDanger?: boolean },
) {
  const {
    variant = "secondary",
    size = "md",
    accent = variant === "primary" ? "indigo" : "slate",
    surface = "app",
    loading = false,
    pressed,
    solidDanger = false,
    leftIcon,
    rightIcon,
    className = "",
    children,
    ...rest
  } = props;

  const presentation = resolveGameButtonPresentation({
    variant,
    size,
    accent,
    surface,
    pressed,
    solidDanger,
  });

  const mergedClassName = `${presentation.className} ${className}`.trim();

  const spinner = loading ? (
    <span
      aria-hidden="true"
      className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  ) : null;

  const content =
    variant === "icon" ? (
      <>
        {spinner ?? leftIcon ?? children}
      </>
    ) : (
      <>
        {spinner ?? leftIcon}
        {children !== undefined && children !== null && <span>{children}</span>}
        {rightIcon}
      </>
    );

  if (typeof (rest as LinkModeProps).href === "string") {
    const {
      href,
      disabled,
      style,
      download,
      ...anchorProps
    } = rest as Omit<LinkModeProps, keyof GameButtonSharedProps> & {
      solidDanger?: boolean;
    };
    const mergedStyle =
      presentation.style || style ? { ...presentation.style, ...style } : undefined;

    const isInternalRoute =
      href.startsWith("/") && !download && !anchorProps.target;
    const isLinkDisabled = Boolean(disabled || loading);
    const disabledLinkClass = isLinkDisabled ? "pointer-events-none opacity-50" : "";

    if (isInternalRoute) {
      return (
        <Link
          href={href}
          aria-disabled={isLinkDisabled || undefined}
          aria-busy={loading || undefined}
          tabIndex={isLinkDisabled ? -1 : anchorProps.tabIndex}
          className={`${mergedClassName} ${disabledLinkClass}`.trim()}
          style={mergedStyle}
          {...anchorProps}
        >
          {content}
        </Link>
      );
    }

    return (
      <a
        href={href}
        download={download}
        aria-disabled={isLinkDisabled || undefined}
        aria-busy={loading || undefined}
        tabIndex={isLinkDisabled ? -1 : anchorProps.tabIndex}
        className={`${mergedClassName} ${disabledLinkClass}`.trim()}
        style={mergedStyle}
        {...anchorProps}
      >
        {content}
      </a>
    );
  }

  const {
    type = "button",
    disabled,
    style,
    ...buttonProps
  } = rest as Omit<ButtonModeProps, keyof GameButtonSharedProps> & {
    solidDanger?: boolean;
  };

  const mergedStyle =
    presentation.style || style ? { ...presentation.style, ...style } : undefined;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-pressed={buttonProps["aria-pressed"] ?? pressed}
      className={mergedClassName}
      style={mergedStyle}
      {...buttonProps}
    >
      {content}
    </button>
  );
}
