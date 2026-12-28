import { describe, expect, it } from "vitest";

import { asError, errorMessage } from "./error-message";

describe("errorMessage", () => {
  it.each([
    [
      { code: "central_unresolved", message: "no central of the daemon" },
      "no central of the daemon",
    ],
    [{ code: "unknown_error", message: "" }, "unknown_error"],
    [{ status: 500 }, '{"status":500}'],
    [new Error("boom"), "boom"],
    [new TypeError(""), "TypeError"],
    ["plain", "plain"],
    [undefined, "undefined"],
    [null, "null"],
  ])("reads %j", (err, expected) => {
    expect(errorMessage(err)).toBe(expected);
  });

  it("survives an object that cannot be serialised", () => {
    const err: Record<string, unknown> = {};
    err.self = err;
    expect(errorMessage(err)).toBe("[object Object]");
  });
});

describe("asError", () => {
  it("wraps Home Assistant's error object and keeps it as the cause", () => {
    const refused = { code: "central_unresolved", message: "no central" };
    const err = asError(refused);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("no central");
    expect((err as Error & { cause?: unknown }).cause).toBe(refused);
  });

  it("passes an Error through", () => {
    const err = new Error("boom");
    expect(asError(err)).toBe(err);
  });
});
