import { describe, expect, it } from "vitest";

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
