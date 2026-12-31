import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  answerDialog,
  createHass,
  formParameter,
  formSchema,
  formSection,
  installDialogStub,
  mount,
  openDialog,
  queryOrThrow,
  settle,
  type FakeHass,
  type WsMessage,
} from "@hmip/test-utils";

import "./channel-config";
import type { HmChannelConfig } from "./channel-config";

const SCHEMA = "homematicip_local/config/get_form_schema";
const OPEN = "homematicip_local/config/session_open";
const SET = "homematicip_local/config/session_set";
const SAVE = "homematicip_local/config/session_save";
const PUT = "homematicip_local/config/put_paramset";

const number = (id: string, current: number, defaultValue: number) =>
  formParameter({
    id,
    label: id,
    type: "integer",
    widget: "number_input",
    current_value: current,
    default: defaultValue,
  });

/** The integration's side of an editing session, reduced to what the view uses. */
function backend(): FakeHass {
  let session: Map<unknown, unknown> | undefined;
  return createHass({
    ws: {
      [SCHEMA]: formSchema({
        sections: [formSection({ parameters: [number("A", 1, 10), number("B", 2, 20)] })],
      }),
      [OPEN]: () => {
        session = new Map();
        return { success: true };
      },
      [SET]: (m: WsMessage) => {
        if (!session) throw { code: "session_not_found", message: "No active session" };
        session.set(m.parameter, m.value);
        const tooHigh = [...session].filter(([, value]) => (value as number) > 100);
        return {
          is_dirty: true,
          can_undo: true,
          can_redo: false,
          validation_errors: Object.fromEntries(tooHigh.map(([id]) => [id, "too_high"])),
        };
      },
      [SAVE]: () => ({
        success: true,
        validated: true,
        validation_errors: {},
        changes_applied: session?.size ?? 0,
      }),
      [PUT]: { success: true, validated: true, validation_errors: {} },
      "homematicip_local/config/session_discard": { success: true },
      "homematicip_local/config/session_undo": {
        performed: true,
        is_dirty: true,
        can_undo: true,
        can_redo: true,
      },
    },
  });
}

async function view(hass: FakeHass): Promise<HmChannelConfig> {
  return mount<HmChannelConfig>("hm-channel-config", {
    hass,
    entryId: "entry-1",
    interfaceId: "ccu-HmIP-RF",
    channelAddress: "VCU0000001:1",
  });
}

async function edit(el: HmChannelConfig, id: string, value: number, currentValue: number) {
  queryOrThrow(el, "hm-config-form").dispatchEvent(
    new CustomEvent("value-changed", { detail: { parameterId: id, value, currentValue } }),
  );
  await settle(el);
}

async function press(el: HmChannelConfig, action: string): Promise<void> {
  queryOrThrow(el, `[data-action="${action}"]`).dispatchEvent(new Event("click"));
  await settle(el);
}

/** Save, confirm, and return the question that was asked. */
async function save(el: HmChannelConfig): Promise<string> {
  await press(el, "save");
  const question = openDialog().textContent!;
  answerDialog(true);
  await settle(el);
  return question;
}

beforeAll(installDialogStub);
afterEach(() => {
  vi.useRealTimers();
  document.querySelectorAll("dialog").forEach((dialog) => dialog.remove());
});

describe("hm-channel-config writes what the confirmation lists", () => {
  let hass: FakeHass;
  let el: HmChannelConfig;

  beforeEach(async () => {
    hass = backend();
    el = await view(hass);
  });

  it("after an edit", async () => {
    await edit(el, "A", 5, 1);
    expect(await save(el)).toContain("A: 1 → 5");

    expect(hass.lastSent(PUT)).toMatchObject({
      entry_id: "entry-1",
      interface_id: "ccu-HmIP-RF",
      channel_address: "VCU0000001:1",
      paramset_key: "MASTER",
      values: { A: 5 },
    });
  });

  it("after a reset to the defaults", async () => {
    await press(el, "reset-defaults");
    await save(el);

    expect(hass.lastSent(PUT).values).toEqual({ A: 10, B: 20 });
  });

  it("after undo and redo", async () => {
    await edit(el, "A", 5, 1);
    await edit(el, "B", 6, 2);
    await press(el, "undo");
    const question = await save(el);

    expect(question).toContain("A: 1 → 5");
    expect(question).not.toContain("B:");
    expect(hass.lastSent(PUT).values).toEqual({ A: 5 });

    await edit(el, "A", 7, 1);
    await press(el, "undo");
    await press(el, "redo");
    await save(el);
    expect(hass.lastSent(PUT).values).toEqual({ A: 7 });
  });

  it("after the integration lost the session", async () => {
    await edit(el, "A", 5, 1);
    hass.respond(SET, (m: WsMessage) => {
      if (m.parameter === "B" && hass.sentOf(OPEN).length === 1) {
        throw { code: "session_not_found", message: "No active session" };
      }
      return { is_dirty: true, can_undo: true, can_redo: false, validation_errors: {} };
    });
    await edit(el, "B", 6, 2);
    await save(el);

    expect(hass.lastSent(PUT).values).toEqual({ A: 5, B: 6 });
  });

  it("but nothing while a value is not valid", async () => {
    await edit(el, "A", 500, 1);
    await save(el);

    expect(hass.sentOf(PUT)).toHaveLength(0);
    expect(
      queryOrThrow<HTMLElement & { validationErrors: object }>(el, "hm-config-form")
        .validationErrors,
    ).toEqual({ A: "too_high" });
  });
});

describe("hm-channel-config session", () => {
  it("keeps the edits however long the view stays open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const hass = backend();
    const el = await view(hass);
    await edit(el, "A", 5, 1);

    await vi.advanceTimersByTimeAsync(300_000);
    await save(el);

    expect(hass.lastSent(PUT).values).toEqual({ A: 5 });
  });

  it("drops an undone value from the validation", async () => {
    const hass = backend();
    const el = await view(hass);
    await edit(el, "A", 500, 1);
    await press(el, "undo");

    expect(
      queryOrThrow<HTMLElement & { validationErrors: object }>(el, "hm-config-form")
        .validationErrors,
    ).toEqual({});
  });
});
