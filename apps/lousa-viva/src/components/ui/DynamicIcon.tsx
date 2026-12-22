import type { SVGProps } from "react";
import type { GameDynamic } from "@/lib/game-engine";

export type DynamicBadgeIconId =
  | GameDynamic
  | "speed_quiz"
  | "crypto_hack"
  | "qr_classic";

interface DynamicIconProps extends SVGProps<SVGSVGElement> {
  dynamic: DynamicBadgeIconId;
}

/**
 * Renders a unique outline SVG icon (strokeWidth=2, currentColor) for each of the
 * 12 board game dynamics (and live QR modes when referenced in results/history).
 */
export function DynamicIcon({
  dynamic,
  className = "h-6 w-6",
  ...props
}: DynamicIconProps) {
  const baseProps: SVGProps<SVGSVGElement> = {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    ...props,
  };

  switch (dynamic) {
    case "team_battle":
      return (
        <svg data-dynamic-icon="team_battle" {...baseProps}>
          <path d="M12 3 4 6.5V12c0 4.5 3.4 8.2 8 9.5 4.6-1.3 8-5 8-9.5V6.5L12 3Z" />
          <path d="M12 3v18" />
          <path d="m8.5 10.5 7 3" />
          <path d="m15.5 10.5-7 3" />
        </svg>
      );

    case "classic":
    case "qr_classic":
      return (
        <svg data-dynamic-icon={dynamic} {...baseProps}>
          <path d="M13 2 4.5 13.5H11L10 22l9.5-11.5H13V2Z" />
        </svg>
      );

    case "collective_challenge":
      return (
        <svg data-dynamic-icon="collective_challenge" {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );

    case "tug_of_war":
      return (
        <svg data-dynamic-icon="tug_of_war" {...baseProps}>
          <path d="M3 12h18" />
          <circle cx="12" cy="12" r="2.25" />
          <path d="m6 9-3 3 3 3" />
          <path d="m18 9 3 3-3 3" />
        </svg>
      );

    case "memory_game":
      return (
        <svg data-dynamic-icon="memory_game" {...baseProps}>
          <rect x="3" y="6" width="11" height="14" rx="2" />
          <path d="M9 6V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
          <path d="M8.5 11.2 10 13l-1.5 1.8L7 13l1.5-1.8Z" />
        </svg>
      );

    case "gameshow_quiz":
      return (
        <svg data-dynamic-icon="gameshow_quiz" {...baseProps}>
          <rect x="9" y="3" width="6" height="10" rx="3" />
          <path d="M5 10a7 7 0 0 0 14 0" />
          <path d="M12 17v4" />
          <path d="M8 21h8" />
          <path d="m19 3.5.5 1.5L21 5.5l-1.5.5-.5 1.5-.5-1.5L17 5.5l1.5-.5.5-1.5Z" />
        </svg>
      );

    case "open_the_box":
      return (
        <svg data-dynamic-icon="open_the_box" {...baseProps}>
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M12 8v13" />
          <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
          <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
        </svg>
      );

    case "anagram":
      return (
        <svg data-dynamic-icon="anagram" {...baseProps}>
          <rect x="3" y="3" width="8.5" height="8.5" rx="1.5" />
          <path d="M5.75 9.5 7.25 5.5l1.5 4" />
          <path d="M6.25 8.2h2" />
          <rect x="12.5" y="12.5" width="8.5" height="8.5" rx="1.5" />
          <path d="M15.25 14.75v4h2a1 1 0 0 0 0-2h-2" />
          <path d="M14.5 6.5h4.5L17.5 5" />
          <path d="M9.5 17.5H5l1.5 1.5" />
        </svg>
      );

    case "speaking_cards":
      return (
        <svg data-dynamic-icon="speaking_cards" {...baseProps}>
          <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3H6a2 2 0 0 1-2-2V6Z" />
          <path d="M9 8.5v3" />
          <path d="M12 7v6" />
          <path d="M15 9v2" />
        </svg>
      );

    case "unjumble":
      return (
        <svg data-dynamic-icon="unjumble" {...baseProps}>
          <rect x="3" y="4" width="9" height="4" rx="1" />
          <rect x="12" y="10" width="9" height="4" rx="1" />
          <rect x="4" y="16" width="11" height="4" rx="1" />
          <path d="M15 6h5" />
          <path d="m18 4 2 2-2 2" />
          <path d="M9 12H4" />
          <path d="m6 10-2 2 2 2" />
        </svg>
      );

    case "flash_cards":
      return (
        <svg data-dynamic-icon="flash_cards" {...baseProps}>
          <rect x="4" y="4" width="14" height="10" rx="2" />
          <path d="M7.5 8h7" />
          <path d="M7.5 11h4.5" />
          <path d="M20 12v3a2 2 0 0 1-2 2H7" />
          <path d="m10 14-3 3 3 3" />
        </svg>
      );

    case "spin_the_wheel":
      return (
        <svg data-dynamic-icon="spin_the_wheel" {...baseProps}>
          <circle cx="12" cy="13" r="8" />
          <circle cx="12" cy="13" r="2" />
          <path d="M12 5v6" />
          <path d="M12 15v6" />
          <path d="m5.1 9 5.2 3" />
          <path d="m13.7 14 5.2 3" />
          <path d="m18.9 9-5.2 3" />
          <path d="m10.3 14-5.2 3" />
          <path d="M12 2v3" />
        </svg>
      );

    case "speed_quiz":
      return (
        <svg data-dynamic-icon="speed_quiz" {...baseProps}>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 2.5" />
          <path d="M10 2h4" />
          <path d="m19 5-1.5 1.5" />
        </svg>
      );

    case "crypto_hack":
      return (
        <svg data-dynamic-icon="crypto_hack" {...baseProps}>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          <circle cx="12" cy="16" r="1.2" />
        </svg>
      );
  }
}
