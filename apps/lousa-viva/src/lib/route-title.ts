import type { MessagesDictionary } from "@/lib/i18n";

type TitleKey = keyof MessagesDictionary["pageTitles"];

const ROUTES: ReadonlyArray<readonly [RegExp, TitleKey]> = [
  [/^\/$/, "home"],
  [/^\/login$/, "login"],
  [/^\/concluir-cadastro$/, "completeSignup"],
  [/^\/lobby\//, "lobby"],
  [/^\/play\//, "play"],
  [/^\/results\//, "results"],
  [/^\/j(\/|$)/, "student"],
  [/^\/dashboard$/, "dashboard"],
  [/^\/history$/, "history"],
  [/^\/admin$/, "admin"],
  [/^\/library$/, "library"],
  [/^\/launch$/, "launch"],
  [/^\/dev\//, "dev"],
];

/** Browser tab title of a route, such as "Results — AulaPlay". */
export function getRouteTitle(
  pathname: string,
  t: MessagesDictionary,
): string {
  const path = pathname.replace(/(.)\/+$/, "$1");
  const key = ROUTES.find(([pattern]) => pattern.test(path))?.[1] ?? "notFound";
  return `${t.pageTitles[key]} — AulaPlay`;
}
