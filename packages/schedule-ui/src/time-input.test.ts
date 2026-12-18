import { afterEach, describe, expect, it, vi } from "vitest";

import { eventSpy, mount, settle } from "@hmip/test-utils";

import { detectTimeEntryMode, parseTimeEntry } from "./time-input";
import type { HmipTimeInput } from "./time-input";

const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0";
const FIREFOX_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0";
const FIREFOX_ANDROID = "Mozilla/5.0 (Android 14; Mobile; rv:153.0) Gecko/153.0 Firefox/153.0";
const FIREFOX_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/153.0 Mobile/15E148 Safari/605.1.15";
const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const SAFARI_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const HA_ANDROID_WEBVIEW =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Home Assistant/2026.12.0";

const inner = (element: HmipTimeInput) => element.shadowRoot!.querySelector("input")!;

/** Type into the text field and commit it the way a blur does. */
const typeAndCommit = async (element: HmipTimeInput, text: string) => {
  const input = inner(element);
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await settle(element);
};

describe("parseTimeEntry", () => {
  it.each([
    ["07:30", "07:30"],
    ["7:30", "07:30"],
    ["7.30", "07:30"],
    ["0730", "07:30"],
    ["730", "07:30"],
    ["7", "07:00"],
    ["07", "07:00"],
    [" 12:05 ", "12:05"],
    ["0000", "00:00"],
    ["23:59", "23:59"],
  ])("reads %j as %j", (text, expected) => {
    expect(parseTimeEntry(text)).toBe(expected);
  });

  it.each(["", "24:00", "2400", "12:60", "25", "7:3", "12:345", "ab", "12-30", "-1:00"])(
    "rejects %j",
    (text) => {
      expect(parseTimeEntry(text)).toBeNull();
    },
  );

  it("accepts 24:00 and reads 23:59 as 24:00 at the end of a day", () => {
    expect(parseTimeEntry("24:00", true)).toBe("24:00");
    expect(parseTimeEntry("2400", true)).toBe("24:00");
    expect(parseTimeEntry("24", true)).toBe("24:00");
    expect(parseTimeEntry("23:59", true)).toBe("24:00");
    expect(parseTimeEntry("24:01", true)).toBeNull();
    expect(parseTimeEntry("18:00", true)).toBe("18:00");
  });
});

describe("detectTimeEntryMode", () => {
  it.each([FIREFOX_LINUX, FIREFOX_WINDOWS])("uses the text field in desktop Firefox: %s", (ua) => {
    expect(detectTimeEntryMode(ua)).toBe("text");
  });

  it.each([FIREFOX_ANDROID, FIREFOX_IOS, CHROME_WINDOWS, SAFARI_MAC, HA_ANDROID_WEBVIEW])(
    "keeps the native control elsewhere: %s",
    (ua) => {
      expect(detectTimeEntryMode(ua)).toBe("native");
    },
  );
});

describe("hmip-time-input", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("native mode", () => {
    it("renders a native time control carrying the value and the label", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "native",
        value: "06:15",
        label: "From",
      });

      expect(inner(element).type).toBe("time");
      expect(inner(element).value).toBe("06:15");
      expect(inner(element).getAttribute("aria-label")).toBe("From");
    });

    it("shows 24:00 as 23:59 and hands 23:59 back as 24:00 at the end of a day", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "native",
        value: "24:00",
        endOfDay: true,
      });
      expect(inner(element).value).toBe("23:59");

      element.value = "18:00";
      await settle(element);
      const changes = eventSpy(element, "change");
      inner(element).value = "23:59";
      inner(element).dispatchEvent(new Event("change", { bubbles: true }));

      expect(changes).toHaveLength(1);
      expect(element.value).toBe("24:00");
    });

    it("is the default outside desktop Firefox", async () => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(CHROME_WINDOWS);
      const element = await mount<HmipTimeInput>("hmip-time-input", { value: "06:15" });

      expect(inner(element).type).toBe("time");
    });
  });

  describe("text mode", () => {
    // Regression: issue #142 — in desktop Firefox on a touchscreen the native
    // time control opened neither a picker nor the on-screen keyboard.
    it("is the default in desktop Firefox and requests a numeric keyboard", async () => {
      vi.spyOn(navigator, "userAgent", "get").mockReturnValue(FIREFOX_LINUX);
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        value: "06:15",
        label: "Time",
      });

      expect(inner(element).type).toBe("text");
      expect(inner(element).inputMode).toBe("numeric");
      expect(inner(element).value).toBe("06:15");
      expect(inner(element).getAttribute("aria-label")).toBe("Time");
    });

    it("normalises a digit-only entry and fires change once", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      const changes = eventSpy(element, "change");

      await typeAndCommit(element, "730");

      expect(changes).toHaveLength(1);
      expect(changes[0].target).toBe(element);
      expect(element.value).toBe("07:30");
      expect(inner(element).value).toBe("07:30");
    });

    it("keeps an entry that is not a time in the field and marks it invalid", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      const changes = eventSpy(element, "change");

      await typeAndCommit(element, "25:00");

      expect(changes).toHaveLength(0);
      expect(element.value).toBe("06:15");
      expect(element.invalid).toBe(true);
      expect(inner(element).value).toBe("25:00");
      expect(inner(element).getAttribute("aria-invalid")).toBe("true");

      await typeAndCommit(element, "08:00");
      expect(element.invalid).toBe(false);
      expect(inner(element).getAttribute("aria-invalid")).toBe("false");
      expect(element.value).toBe("08:00");
    });

    it("clears the invalid mark when the field is emptied", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });

      await typeAndCommit(element, "ab");
      expect(element.invalid).toBe(true);

      await typeAndCommit(element, "");
      expect(element.invalid).toBe(false);
      expect(inner(element).value).toBe("06:15");
    });

    it("restores the value when the field is emptied", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      const changes = eventSpy(element, "change");

      await typeAndCommit(element, "");

      expect(changes).toHaveLength(0);
      expect(inner(element).value).toBe("06:15");
    });

    it("fires no change when the entry normalises to the current value", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      const changes = eventSpy(element, "change");

      await typeAndCommit(element, "615");

      expect(changes).toHaveLength(0);
    });

    it("commits on Enter", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      const changes = eventSpy(element, "change");
      inner(element).value = "9";
      inner(element).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));

      expect(changes).toHaveLength(1);
      expect(element.value).toBe("09:00");
    });

    it("shows and accepts 24:00 at the end of a day", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "24:00",
        endOfDay: true,
      });
      expect(inner(element).value).toBe("24:00");

      await typeAndCommit(element, "1800");
      expect(element.value).toBe("18:00");
      await typeAndCommit(element, "2400");
      expect(element.value).toBe("24:00");
    });

    it("shows a new value set from outside", async () => {
      const element = await mount<HmipTimeInput>("hmip-time-input", {
        mode: "text",
        value: "06:15",
      });
      element.value = "10:00";
      await settle(element);

      expect(inner(element).value).toBe("10:00");
    });
  });

  it("forwards focus to the field", async () => {
    const element = await mount<HmipTimeInput>("hmip-time-input", { mode: "text", value: "" });
    element.focus();

    expect(element.shadowRoot!.activeElement).toBe(inner(element));
  });
});
