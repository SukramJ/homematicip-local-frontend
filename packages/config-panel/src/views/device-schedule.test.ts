import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  answerDialog,
  createHass,
  deepQuery,
  eventSpy,
  installDialogStub,
  mount,
  openDialog,
  optionsOf,
  pickFile,
  queryOrThrow,
  settle,
  type FakeHass,
} from "@hmip/test-utils";

import "./device-schedule";
import type { HmDeviceSchedule } from "./device-schedule";
import type { ClimateScheduleData, DeviceScheduleData, ScheduleDeviceInfo } from "../types";

const LIST_SCHEDULE_DEVICES = "homematicip_local/config/list_schedule_devices";
const GET_CLIMATE_SCHEDULE = "homematicip_local/config/get_climate_schedule";

const heatingGroup: ScheduleDeviceInfo = {
  address: "INT0000001",
  name: "Wohnzimmer",
  model: "HmIP-HEATING",
  interface_id: "ccu-HmIP-RF",
  channel_address: "INT0000001:1",
  schedule_type: "climate",
};

function climateSchedule(overrides: Partial<ClimateScheduleData> = {}): ClimateScheduleData {
  return {
    // A weekday key lets the first load use this response without a second call.
    schedule_data: { MONDAY: { base_temperature: 18, periods: [] } },
    available_profiles: ["P1", "P2", "P3"],
    active_profile: "P1",
    device_active_profile_index: 1,
    min_temp: 5,
    max_temp: 30.5,
    step: 0.5,
    ...overrides,
  };
}

async function profileOptions(
  schedule: ClimateScheduleData,
): Promise<{ value: string; label: string }[]> {
  const hass = createHass({
    ws: {
      [LIST_SCHEDULE_DEVICES]: { devices: [heatingGroup] },
      [GET_CLIMATE_SCHEDULE]: schedule,
    },
  });
  const view = await mount<HmDeviceSchedule>("hm-device-schedule", { hass, entryId: "entry-1" });
  const select = deepQuery(view, ".profile-selector ha-select");
  expect(select).not.toBeNull();
  return optionsOf(select!);
}

describe("hm-device-schedule profile selector", () => {
  it("marks the profile named by device_active_profile_index", async () => {
    const options = await profileOptions(climateSchedule({ device_active_profile_index: 2 }));

    expect(options.map((o) => o.label)).toEqual(["P1", "P2 (Active profile)", "P3"]);
  });

  // Issue #114: the backend lists profiles in the order the CCU returns the
  // MASTER paramset keys, which is not guaranteed to be P1, P2, P3.
  it("marks the active profile by name, not by list position", async () => {
    const options = await profileOptions(
      climateSchedule({ available_profiles: ["P2", "P3", "P1"], device_active_profile_index: 1 }),
    );

    const marked = options.filter((o) => o.label.includes("Active profile"));
    expect(marked.map((o) => o.value)).toEqual(["P1"]);
  });

  it("lists the profiles in numeric order whatever order the backend sends", async () => {
    const options = await profileOptions(
      climateSchedule({ available_profiles: ["P2", "P3", "P1"], device_active_profile_index: 1 }),
    );

    expect(options.map((o) => o.value)).toEqual(["P1", "P2", "P3"]);
  });

  it("marks no profile while the device does not report one", async () => {
    const options = await profileOptions(climateSchedule({ device_active_profile_index: null }));

    expect(options.map((o) => o.label)).toEqual(["P1", "P2", "P3"]);
  });
});

describe("hm-device-schedule import", () => {
  const SET_WEEKDAY = "homematicip_local/config/set_climate_schedule_weekday";
  const GET_SCHEDULE = "homematicip_local/config/get_device_schedule";
  const SET_SCHEDULE = "homematicip_local/config/set_device_schedule";

  const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
  const week = (temperature: number) =>
    Object.fromEntries(
      DAYS.map((day) => [
        day,
        { base_temperature: 17, periods: [{ starttime: "06:00", endtime: "09:00", temperature }] },
      ]),
    );

  const doorLock: ScheduleDeviceInfo = {
    ...heatingGroup,
    address: "VCU0000009",
    name: "Haustür",
    model: "HmIP-DLD",
    schedule_type: "default",
  };

  const createBackend = (device: ScheduleDeviceInfo): FakeHass =>
    createHass({
      ws: {
        [LIST_SCHEDULE_DEVICES]: { devices: [device] },
        [GET_CLIMATE_SCHEDULE]: climateSchedule({ active_profile: "P2", max_temp: 25 }),
        [SET_WEEKDAY]: { success: true },
        [GET_SCHEDULE]: {
          schedule_data: { entries: {} },
          max_entries: 20,
          available_target_channels: {},
          schedule_domain: "lock",
          schedule_enabled: null,
          supported_schedule_fields: [],
        } satisfies DeviceScheduleData,
        [SET_SCHEDULE]: { success: true },
      },
    });

  async function importFile(device: ScheduleDeviceInfo, content: unknown) {
    const hass = createBackend(device);
    const view = await mount<HmDeviceSchedule>("hm-device-schedule", { hass, entryId: "entry-1" });
    const toasts = eventSpy<{ message: string }>(view, "hass-notification");
    await pickFile(
      () => queryOrThrow(view, '[data-action="import"]').dispatchEvent(new Event("click")),
      typeof content === "string" ? content : JSON.stringify(content),
    );
    await settle(view);
    return { hass, view, toasts };
  }

  beforeAll(installDialogStub);
  afterEach(() => document.querySelectorAll("dialog").forEach((dialog) => dialog.remove()));

  it("writes every weekday of a heating schedule to the profile it asked about", async () => {
    const { hass, view, toasts } = await importFile(heatingGroup, week(21));

    expect(openDialog().textContent).toContain("Wohnzimmer");
    expect(openDialog().textContent).toContain("P2");
    expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(0);

    answerDialog(true);
    await settle(view);
    const sent = hass.sentOf(SET_WEEKDAY);
    expect(sent.map((message) => message.weekday)).toEqual(DAYS);
    expect(new Set(sent.map((message) => message.profile))).toEqual(new Set(["P2"]));
    expect(sent[0]).toMatchObject({
      device_address: "INT0000001",
      base_temperature: 17,
      simple_weekday_list: [{ starttime: "06:00", endtime: "09:00", temperature: 21 }],
    });
    expect(toasts.at(-1)!.detail.message).toBe("Schedule imported.");
  });

  it.each([
    ["a file of another kind", { entries: {} }],
    ["a temperature the device does not take", week(29)],
    ["periods that are no list", { ...week(21), FRIDAY: { base_temperature: 17, periods: {} } }],
    [
      "a temperature that is no number",
      { ...week(21), FRIDAY: { base_temperature: "x", periods: [] } },
    ],
  ])("refuses %s for a heating schedule", async (_name, content) => {
    const { hass, toasts } = await importFile(heatingGroup, content);

    expect(document.querySelector("dialog")).toBeNull();
    expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(0);
    expect(toasts.at(-1)!.detail.message).toBe("Failed to import schedule.");
  });

  it("names the device, the number of entries and what they do to the lock", async () => {
    const entry = {
      weekdays: ["MONDAY"],
      time: "02:00",
      condition: "fixed_time",
      target_channels: ["1_1"],
      lock_mode: "door_lock",
      lock_action: "unlock_autorelock_end",
    };
    const content = { entries: { "1": entry } };
    const { hass, view } = await importFile(doorLock, content);

    const question = openDialog().textContent!;
    expect(question).toContain("Haustür");
    expect(question).toContain("1 entries");
    expect(question).toContain("Mon 02:00: Unlock + Auto-Relock end (1_1)");
    expect(hass.sentOf(SET_SCHEDULE)).toHaveLength(0);

    answerDialog(true);
    await settle(view);
    expect(hass.lastSent(SET_SCHEDULE)).toMatchObject({
      device_address: "VCU0000009",
      schedule_data: content,
    });
  });

  it("refuses a file without entries, and one that is too large", async () => {
    const wrong = await importFile(doorLock, week(21));
    expect(document.querySelector("dialog")).toBeNull();
    expect(wrong.toasts.at(-1)!.detail.message).toBe("Failed to import schedule.");

    const large = await importFile(doorLock, " ".repeat(1024 * 1024 + 1));
    expect(large.toasts.at(-1)!.detail.message).toContain("The file is too large");
    expect(document.querySelector("dialog")).toBeNull();
  });
});
