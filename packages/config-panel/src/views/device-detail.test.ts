import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  answerDialog,
  channelInfo,
  createHass,
  deviceInfo,
  eventSpy,
  installDialogStub,
  mount,
  openDialog,
  pickFile,
  queryAll,
  settle,
  type FakeHass,
} from "@hmip/test-utils";

import "./device-detail";
import type { HmDeviceDetail } from "./device-detail";

const IMPORT = "homematicip_local/config/import_paramset";
const IMPORT_BUTTON = '[data-action="import"]';

const createBackend = (): FakeHass =>
  createHass({
    ws: {
      "homematicip_local/config/list_devices": {
        devices: [
          deviceInfo({
            address: "VCU0000001",
            channels: ["VCU0000001", "VCU0000001:0", "VCU0000001:1"].map((address) =>
              channelInfo({ address }),
            ),
          }),
        ],
      },
      "homematicip_local/config/list_schedule_devices": { devices: [] },
      [IMPORT]: { success: true, validated: true, validation_errors: {} },
    },
  });

const view = (hass: FakeHass, editable = true): Promise<HmDeviceDetail> =>
  mount<HmDeviceDetail>("hm-device-detail", {
    hass,
    entryId: "entry-1",
    interfaceId: "ccu-HmIP-RF",
    deviceAddress: "VCU0000001",
    editable,
  });

const exported = JSON.stringify({
  version: "1.0",
  channel_address: "VCU0000009:1",
  values: { LONG_PRESS_TIME: 0.4, "NAME<b>": true },
});

async function importFile(el: HmDeviceDetail, content: string): Promise<void> {
  await pickFile(() => {
    queryAll(el, IMPORT_BUTTON).at(-1)!.dispatchEvent(new Event("click"));
  }, content);
  await settle(el);
}

beforeAll(installDialogStub);
afterEach(() => document.querySelectorAll("dialog").forEach((dialog) => dialog.remove()));

describe("hm-device-detail import", () => {
  it("lists the values of the file before it writes them", async () => {
    const hass = createBackend();
    const el = await view(hass);
    await importFile(el, exported);

    const question = openDialog().textContent!;
    expect(question).toContain("VCU0000001:1");
    expect(question).toContain("LONG_PRESS_TIME: 0.4");
    expect(question).toContain("NAME<b>: true");
    expect(hass.sentOf(IMPORT)).toHaveLength(0);

    answerDialog(true);
    await settle(el);
    expect(hass.lastSent(IMPORT)).toMatchObject({
      channel_address: "VCU0000001:1",
      json_data: exported,
    });
  });

  it.each([
    ["no JSON", "{", "Failed to import configuration."],
    ["a file without values", "{}", "Failed to import configuration."],
    ["a file that is too large", " ".repeat(1024 * 1024 + 1), "The file is too large"],
  ])("refuses %s without asking", async (_name, content, message) => {
    const hass = createBackend();
    const el = await view(hass);
    const toasts = eventSpy<{ message: string }>(el, "hass-notification");
    await importFile(el, content);

    expect(document.querySelector("dialog")).toBeNull();
    expect(hass.sentOf(IMPORT)).toHaveLength(0);
    expect(toasts.at(-1)!.detail.message).toContain(message);
  });

  it("is offered only with the right to configure devices", async () => {
    expect(queryAll(await view(createBackend()), IMPORT_BUTTON)).toHaveLength(3);
    expect(queryAll(await view(createBackend(), false), IMPORT_BUTTON)).toHaveLength(0);
  });
});
