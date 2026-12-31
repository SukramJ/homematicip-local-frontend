/**
 * Localization module for schedule components.
 */

import type { ScheduleTranslations, SupportedLanguage } from "./types";
import type { ScheduleDomain } from "../models/device-types";
import { en } from "./en";
import { de } from "./de";

export type { ScheduleTranslations, SupportedLanguage };

const translations: Record<string, ScheduleTranslations> = {
  en,
  de,
};

/**
 * Return translations for a language with fallback to English.
 */
export function getTranslations(language: string): ScheduleTranslations {
  const lang = language.toLowerCase().split("-")[0];
  return translations[lang] || translations.en;
}

/**
 * Fill the `{name}` placeholders of a template. Each name is filled once, and
 * a value is inserted as it is: neither `$&` nor `{other}` in it means anything.
 */
export function formatString(template: string, params: Record<string, string | number>): string {
  const filled = new Set<string>();
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    if (filled.has(name) || !Object.hasOwn(params, name)) return placeholder;
    filled.add(name);
    return String(params[name]);
  });
}

/**
 * Return localized domain label.
 */
export function getDomainLabel(domain: ScheduleDomain | undefined, language: string): string {
  if (!domain) return "";
  const t = getTranslations(language);
  return t.domains[domain] || domain;
}
