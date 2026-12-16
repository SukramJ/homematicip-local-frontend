import type { LocalizedText } from "../panel-api";

/** A catalog text in the user's language, English as fallback. */
export function catalogText(text: LocalizedText | undefined, language: string): string {
  if (!text) return "";
  return text[language] ?? text[language.split("-")[0]] ?? text.en ?? Object.values(text)[0] ?? "";
}
