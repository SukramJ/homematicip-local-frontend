/**
 * The text of anything a call can reject with.
 *
 * `hass.callWS` and `hass.callService` do not reject with an `Error` when Home
 * Assistant refuses a command: they pass on the plain `{code, message}` object
 * of the response, which `String()` turns into "[object Object]".
 */
export function errorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const { message, code } = err as { message?: unknown; code?: unknown };
    if (typeof message === "string" && message) return message;
    if (typeof code === "string" && code) return code;
    if (!(err instanceof Error)) {
      try {
        return JSON.stringify(err) ?? String(err);
      } catch {
        return String(err);
      }
    }
  }
  return String(err);
}

/**
 * Whether Home Assistant refused a call because the user lacks the right. The
 * code decides: the message is free text ("Insufficient permissions").
 */
export function isUnauthorized(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  if ((err as { code?: unknown }).code === "unauthorized") return true;
  return /unauthorized/i.test(errorMessage(err));
}

/**
 * `err` as an `Error`, for code outside this repository that reads `message`
 * off an `instanceof Error` only. The original stays reachable as `cause`.
 */
export function asError(err: unknown): Error {
  if (err instanceof Error) return err;
  const error = new Error(errorMessage(err)) as Error & { cause?: unknown };
  error.cause = err;
  return error;
}
