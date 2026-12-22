export * from "./core";
export { PT_BR_MESSAGES } from "./pt-br";
export { EN_US_MESSAGES, type MessagesDictionary } from "./en-us";

import type { AppLocale } from "./core";
import { PT_BR_MESSAGES } from "./pt-br";
import { EN_US_MESSAGES, type MessagesDictionary } from "./en-us";

export const MESSAGES_BY_LOCALE: Record<AppLocale, MessagesDictionary> = {
  "pt-BR": PT_BR_MESSAGES,
  "en-US": EN_US_MESSAGES,
};

export function getMessages(locale: AppLocale): MessagesDictionary {
  return MESSAGES_BY_LOCALE[locale] ?? PT_BR_MESSAGES;
}
