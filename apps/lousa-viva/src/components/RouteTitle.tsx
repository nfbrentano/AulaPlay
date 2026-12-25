"use client";

import { usePathname } from "next/navigation";
import { useLocale } from "@/components/LocaleProvider";
import { getRouteTitle } from "@/lib/route-title";

/** React places this `<title>` in the head and keeps it up to date. */
export function RouteTitle() {
  const pathname = usePathname();
  const { t } = useLocale();
  return <title>{getRouteTitle(pathname ?? "/", t)}</title>;
}
