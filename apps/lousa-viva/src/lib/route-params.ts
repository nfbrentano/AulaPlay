"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

/**
 * Resolves a dynamic route parameter (`sessionId` or `pin`) in both SSR/dev mode
 * and Firebase Hosting static export rewrites where the HTML shell is pre-rendered
 * with a placeholder segment (e.g. `session` or `000000`).
 */
export function resolveDynamicRouteParam(
  propValue: string,
  placeholder: string,
  pathnamePattern: RegExp,
  pathname: string | null,
): string {
  const match = pathname?.match(pathnamePattern);
  if (match?.[1]) {
    return decodeURIComponent(match[1]);
  }
  return propValue === placeholder ? "" : propValue;
}

const subscribeToNothing = () => () => {};

/**
 * Reads the route parameter from the router, not from `window.location`: during a
 * client-side navigation the browser address is still the previous page's when the
 * new page first renders.
 *
 * Returns "" while the id is unknown (pre-rendered placeholder shell, up to and
 * including hydration). Callers must show loading for "", never an error, and
 * should use the id as `key` so nothing from a previous id is kept.
 */
export function useDynamicRouteParam(
  propValue: string,
  placeholder: string,
  pathnamePattern: RegExp,
): string {
  const pathname = usePathname();
  const isHydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  return resolveDynamicRouteParam(
    propValue,
    placeholder,
    pathnamePattern,
    isHydrated ? pathname : null,
  );
}
