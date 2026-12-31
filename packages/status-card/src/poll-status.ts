import { html, nothing } from "lit";
import { errorMessage, isUnauthorized } from "@hmip/panel-api";
import { formatString, type StatusCardTranslations } from "./localization";

/** Shortest pause between two polls, the least the visual editors offer. */
const MIN_POLL_SECONDS = 5;

/** The configured pause in milliseconds; `fallback` seconds for a value that is no number. */
export function pollDelay(configured: unknown, fallback: number): number {
  const seconds = typeof configured === "number" ? configured : Number(configured ?? fallback);
  return Math.max(MIN_POLL_SECONDS, Number.isFinite(seconds) ? seconds : fallback) * 1000;
}

/** Why the last poll failed, as the cards tell it. */
export function pollErrorText(err: unknown, t: StatusCardTranslations): string {
  return isUnauthorized(err) ? t.readNotPermitted : t.error;
}

/** Why an acknowledge failed. */
export function acknowledgeErrorText(err: unknown, t: StatusCardTranslations): string {
  return isUnauthorized(err)
    ? t.acknowledgeNotPermitted
    : formatString(t.acknowledgeFailed, { error: errorMessage(err) });
}

/** The note above data that a failed poll could not renew. */
export function renderPollError(
  failure: unknown,
  lastUpdate: Date | undefined,
  t: StatusCardTranslations,
  language: string,
) {
  if (failure === undefined) return nothing;
  const time = lastUpdate?.toLocaleString(language, { dateStyle: "short", timeStyle: "short" });
  return html`<div class="error-msg" role="status">
    ${pollErrorText(failure, t)} ${time ? formatString(t.lastUpdate, { time }) : nothing}
  </div>`;
}
