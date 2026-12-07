import type { OptionShape } from "@/lib/option-palette";

interface OptionShapeIconProps {
  shape: OptionShape;
  className?: string;
}

export function OptionShapeIcon({
  shape,
  className = "h-6 w-6",
}: OptionShapeIconProps) {
  switch (shape) {
    case "triangle":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <polygon points="12,3 22,20 2,20" />
        </svg>
      );
    case "diamond":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <polygon points="12,2 22,12 12,22 2,12" />
        </svg>
      );
    case "circle":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "square":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={className}
        >
          <rect x="4" y="4" width="16" height="16" rx="2" />
        </svg>
      );
  }
}
