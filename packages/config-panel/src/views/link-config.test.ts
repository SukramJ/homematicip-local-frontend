import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  answerDialog,
  createHass,
  formParameter,
  formSchema,
  formSection,
  installDialogStub,
  mount,
  openDialog,
  query,
  queryOrThrow,
  selectOption,
  settle,
  type FakeHass,
  type WsMessage,
} from "@hmip/test-utils";

import "./link-config";
import type { HmLinkConfig } from "./link-config";

const SCHEMA = "homematicip_local/config/get_link_form_schema";
const PROFILES = "homematicip_local/config/get_link_profiles";
const TEST = "homematicip_local/config/test_link_profile";
const PUT = "homematicip_local/config/put_link_paramset";

const SENDER = "VCU0000001:1";
const RECEIVER = "VCU0000002:4";
const TEST_BUTTON = '[data-action="test-profile"]';

/** Both ends of the link have a parameter LEVEL, with other labels and values. */
const schemaOf = (label: string, current: number) =>
  formSchema({
    sections: [
      formSection({
        parameters: [
          formParameter({ id: "LEVEL", label, type: "integer", current_value: current }),
        ],
      }),
    ],
  });

const createBackend = (): FakeHass =>
  createHass({
    ws: {
      [SCHEMA]: (m: WsMessage) =>
        m.receiver_channel_address === RECEIVER ? schemaOf("Dimmer", 1) : schemaOf("Button", 7),
      [PROFILES]: {
        profiles: [
          {
            id: 3,
            name: "Staircase",
            description: "",
            editable_params: [],
            fixed_params: {},
            default_values: {},
          },
        ],
        active_profile_id: 3,
      },
      [TEST]: { success: true, applied_values: {} },
      [PUT]: { success: true },
    },
  });

const view = (hass: FakeHass, editable = true): Promise<HmLinkConfig> =>
  mount<HmLinkConfig>("hm-link-config", {
    hass,
    entryId: "entry-1",
    interfaceId: "ccu-HmIP-RF",
    senderAddress: SENDER,
    receiverAddress: RECEIVER,
    receiverDeviceName: "Hall Light",
    editable,
  });

beforeAll(installDialogStub);
afterEach(() => document.querySelectorAll("dialog").forEach((dialog) => dialog.remove()));

describe("hm-link-config profile test", () => {
  let hass: FakeHass;
  beforeEach(() => {
    hass = createBackend();
  });

  const press = async (el: HmLinkConfig) => {
    queryOrThrow(el, TEST_BUTTON).dispatchEvent(new Event("click"));
    await settle(el);
  };

  it("asks first and says that the values stay on the device", async () => {
    const el = await view(hass);
    await press(el);

    const question = openDialog().textContent!;
    expect(question).toContain("Staircase");
    expect(question).toContain("stay");
    expect(hass.sentOf(TEST)).toHaveLength(0);

    answerDialog(false);
    await settle(el);
    expect(hass.sentOf(TEST)).toHaveLength(0);
  });

  it("applies the profile once confirmed", async () => {
    const el = await view(hass);
    await press(el);
    answerDialog(true);
    await settle(el);

    expect(hass.lastSent(TEST)).toMatchObject({
      sender_channel_address: SENDER,
      receiver_channel_address: RECEIVER,
      profile_id: 3,
    });
  });

  it("is not offered without the right to edit links", async () => {
    const el = await view(hass, false);

    expect(query(el, ".profile-selector")).not.toBeNull();
    expect(query(el, TEST_BUTTON)).toBeNull();
  });
});

describe("hm-link-config save", () => {
  it("lists a sender value with the sender's label and old value", async () => {
    const hass = createBackend();
    const el = await view(hass);
    selectOption(queryOrThrow(el, ".profile-selector ha-select"), "0");
    const forms = [...el.shadowRoot!.querySelectorAll("hm-config-form")];
    forms.at(-1)!.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { parameterId: "LEVEL", value: 9, currentValue: 7 },
      }),
    );
    await settle(el);
    queryOrThrow(el, '[data-action="save"]').dispatchEvent(new Event("click"));
    await settle(el);

    expect(openDialog().textContent).toContain("Button: 7 → 9");
    answerDialog(true);
    await settle(el);
    expect(hass.lastSent(PUT)).toMatchObject({
      sender_channel_address: RECEIVER,
      receiver_channel_address: SENDER,
      values: { LEVEL: 9 },
    });
  });
});
