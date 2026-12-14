/**
 * Resolves a dynamic route parameter (`sessionId` or `pin`) in both SSR/dev mode
 * and Firebase Hosting static export rewrites where the HTML shell is pre-rendered
 * with a placeholder segment (e.g. `session` or `000000`).
 */
export function resolveDynamicRouteParam(
  propValue: string,
  placeholder: string,
  pathnamePattern: RegExp,
): string {
  if (typeof window !== "undefined") {
    const match = window.location.pathname.match(pathnamePattern);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return propValue === placeholder ? "" : propValue;
}
