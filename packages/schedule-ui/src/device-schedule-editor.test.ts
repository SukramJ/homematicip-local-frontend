import { afterEach, describe, expect, it, vi } from "vitest";

import { click, deepQuery, eventSpy, mount, setChecked, textOf, update } from "@hmip/test-utils";
import type { SimpleScheduleEntry } from "@hmip/schedule-core";

import "./device-schedule-editor";
import type { HmipDeviceScheduleEditor } from "./device-schedule-editor";
import type { DeviceEditorTranslations, SaveDeviceEventDetail } from "./types";

/** Every label is its own key, nested label maps included. */
const labels: object = new Proxy(
  {},
  { get: (_target, key) => (String(key).endsWith("Labels") ? labels : String(key)) },
);
const translations = labels as DeviceEditorTranslations;

const entry = (overrides: Partial<SimpleScheduleEntry> = {}): SimpleScheduleEntry => ({
  weekdays: ["MONDAY"],
  time: "12:00",
  condition: "fixed_time",
  astro_type: null,
  astro_offset_minutes: 0,
  target_channels: ["1_1"],
  level: 1,
  level_2: null,
  duration: null,
  ramp_time: null,
  lock_mode: null,
  lock_action: null,
  permission: null,
  ...overrides,
});

const mountEditor = (value: SimpleScheduleEntry) =>
  mount<HmipDeviceScheduleEditor>("hmip-device-schedule-editor", {
    open: true,
    groupNo: "1",
    domain: "light",
    entry: value,
    translations,
  });

const permanentCheckbox = (editor: HmipDeviceScheduleEditor) =>
  deepQuery<HTMLElement & { checked: boolean }>(editor, ".permanent-label ha-checkbox")!;

const save = async (editor: HmipDeviceScheduleEditor) => {
  const saves = eventSpy<SaveDeviceEventDetail>(editor, "save-event");
  const buttons = [...editor.shadowRoot!.querySelectorAll("ha-button")];
  await click(
    buttons.find((b) => textOf(b).includes("save"))!,
    editor,
  );
  return saves;
};

describe("hmip-device-schedule-editor permanent duration", () => {
  it("shows a permanent duration as checked and saves it unchanged", async () => {
    const editor = await mountEditor(entry({ duration: "permanent", ramp_time: "permanent" }));

    expect(permanentCheckbox(editor).checked).toBe(true);
    expect(deepQuery(editor, ".ramp-permanent-hint")).not.toBeNull();

    const saves = await save(editor);
    expect(saves).toHaveLength(1);
    expect(saves[0].detail.entry.duration).toBe("permanent");
    expect(saves[0].detail.entry.ramp_time).toBe("permanent");
  });

  it("writes the permanent word, not null, when the checkbox is set", async () => {
    const editor = await mountEditor(entry({ duration: "5min" }));
    expect(permanentCheckbox(editor).checked).toBe(false);
    expect(deepQuery(editor, ".ramp-permanent-hint")).toBeNull();

    setChecked(permanentCheckbox(editor), true);
    await update(editor, {});

    const saves = await save(editor);
    expect(saves[0].detail.entry.duration).toBe("permanent");
  });

  it("does not show null as permanent", async () => {
    const editor = await mountEditor(entry({ duration: null }));
    expect(permanentCheckbox(editor).checked).toBe(false);
  });
});

// Regression: issue #142 — the time field was a native `type="time"`, which in
// desktop Firefox on a touchscreen raised neither a picker nor the keyboard.
describe("hmip-device-schedule-editor time field", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const timeField = (editor: HmipDeviceScheduleEditor) =>
    deepQuery(editor, "hmip-time-input")!.shadowRoot!.querySelector("input")!;

  it("takes a typed time in desktop Firefox and saves it as HH:MM", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0",
    );
    const editor = await mountEditor(entry({ time: "12:00" }));
    const field = timeField(editor);

    expect(field.type).toBe("text");
    expect(field.inputMode).toBe("numeric");
    expect(field.getAttribute("aria-label")).toBe("time");

    field.value = "0645";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await update(editor, {});

    const saves = await save(editor);
    expect(saves[0].detail.entry.time).toBe("06:45");
  });

  it("does not save while the field holds text that is not a time", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0",
    );
    const editor = await mountEditor(entry({ time: "12:00" }));
    const field = timeField(editor);

    field.value = "25:00";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await update(editor, {});

    const saves = await save(editor);
    expect(saves).toHaveLength(0);
    expect(deepQuery(editor, "ha-dialog")).not.toBeNull();
    expect(timeField(editor).value).toBe("25:00");
    expect(textOf(deepQuery(editor, 'ha-alert[alert-type="error"]')!)).toContain("invalidTime");

    timeField(editor).value = "0645";
    timeField(editor).dispatchEvent(new Event("change", { bubbles: true }));
    await update(editor, {});

    const retried = await save(editor);
    expect(retried).toHaveLength(1);
    expect(retried[0].detail.entry.time).toBe("06:45");
  });

  it("keeps the native time control elsewhere", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    );
    const editor = await mountEditor(entry({ time: "12:00" }));
    const field = timeField(editor);

    expect(field.type).toBe("time");

    field.value = "06:45";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await update(editor, {});

    const saves = await save(editor);
    expect(saves[0].detail.entry.time).toBe("06:45");
  });
});
