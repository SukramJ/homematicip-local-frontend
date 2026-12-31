import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createHass,
  deviceInfo,
  maintenance,
  queryAll,
  textOf,
  type FakeHass,
  type WsResponse,
} from "@hmip/test-utils";
import type { AlarmMessage, ServiceMessage } from "@hmip/panel-api";

import "./device-status-card";
import "./messages-card";
import "./system-health-card";

const DEVICES = "homematicip_local/config/list_devices";
const SERVICE = "homematicip_local/ccu/get_service_messages";
const ALARMS = "homematicip_local/ccu/get_alarm_messages";
const ACK_SERVICE = "homematicip_local/ccu/acknowledge_service_message";
const ACK_ALARM = "homematicip_local/ccu/acknowledge_alarm_message";
const HEALTH = "homematicip_local/integration/get_system_health";
const STATISTICS = "homematicip_local/integration/get_device_statistics";
const REGISTRY = "config/entity_registry/list";

const refusal = { code: "unauthorized", message: "Insufficient permissions" };

const alarm = {
  alarm_id: "a1",
  name: "Smoke",
  display_name: "Smoke detected",
  device_name: "Kitchen",
  counter: 1,
  timestamp: "",
} as AlarmMessage;
const message = {
  msg_id: "m1",
  name: "LOWBAT",
  display_name: "Low battery",
  device_name: "Hall",
  counter: 1,
  timestamp: "",
  quittable: true,
} as ServiceMessage;

type Card = HTMLElement & { hass: unknown; setConfig(config: object): void };

const cards: Card[] = [];

/** Mount a card the way Lovelace does and let its first poll finish. */
async function mountCard(
  tag: string,
  ws: Record<string, WsResponse>,
  { language, ...config }: Record<string, unknown> = {},
): Promise<{ card: Card; hass: FakeHass }> {
  const hass = createHass({ ws, language: language as string | undefined });
  const card = document.createElement(tag) as Card;
  card.setConfig({ entry_id: "entry-1", ...config });
  card.hass = hass;
  document.body.append(card);
  cards.push(card);
  await vi.advanceTimersByTimeAsync(10);
  return { card, hass };
}

const KINDS = [
  {
    tag: "homematicip-device-status-card",
    command: DEVICES,
    ws: { [DEVICES]: { devices: [deviceInfo()] } },
    shown: "All devices OK",
  },
  {
    tag: "homematicip-messages-card",
    command: SERVICE,
    ws: { [SERVICE]: { messages: [message] }, [ALARMS]: { alarms: [] } },
    shown: "Low battery",
  },
  {
    tag: "homematicip-system-health-card",
    command: HEALTH,
    ws: {
      [HEALTH]: { central_state: "running", overall_health_score: 1 },
      [STATISTICS]: { total_devices: 3, unreachable_devices: 0, firmware_updatable_devices: 0 },
      [REGISTRY]: [],
    },
    shown: "100%",
  },
];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 5, 1, 14, 5) });
});
afterEach(() => {
  while (cards.length > 0) cards.pop()!.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(KINDS)("$tag polling", ({ tag, command, ws, shown }) => {
  it("says since when its data is old once a poll fails, until one succeeds", async () => {
    const { card, hass } = await mountCard(tag, ws);
    expect(textOf(card)).toContain(shown);
    expect(textOf(card)).not.toContain("Error loading data");

    hass.failWith(command, new Error("offline"));
    await vi.advanceTimersByTimeAsync(61_000);
    expect(textOf(card)).toContain("Error loading data");
    expect(textOf(card)).toMatch(/Last update: .*2:05/);
    expect(queryAll(card, ".badge.ok")).toHaveLength(0);

    hass.respond(command, (ws as Record<string, WsResponse>)[command]);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(textOf(card)).not.toContain("Error loading data");
  });

  it("names a missing right", async () => {
    const { card } = await mountCard(tag, {
      ...ws,
      [command]: () => {
        throw refusal;
      },
    });
    expect(textOf(card)).toContain("You don't have permission to read this data.");
  });

  it.each([0, -1, "x", null])(
    "waits at least 5 seconds with poll_interval %j",
    async (interval) => {
      const { hass } = await mountCard(tag, ws, { poll_interval: interval });

      await vi.advanceTimersByTimeAsync(4_900);
      expect(hass.sentOf(command)).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(60_200);
      expect(hass.sentOf(command).length).toBeGreaterThan(1);
    },
  );

  it("stops when it is removed while a call is under way", async () => {
    let answer: (value: unknown) => void = () => {};
    const { card, hass } = await mountCard(tag, {
      ...ws,
      [command]: () => new Promise((resolve) => (answer = resolve)),
    });
    card.remove();
    answer((ws as Record<string, unknown>)[command]);
    await vi.advanceTimersByTimeAsync(600_000);

    expect(hass.sentOf(command)).toHaveLength(1);
  });
});

describe("device status card", () => {
  it("counts every device with a problem, also those it does not list", async () => {
    const devices = Array.from({ length: 12 }, (_, i) =>
      deviceInfo({ address: `VCU${i}`, maintenance: maintenance({ unreach: true }) }),
    );
    const { card } = await mountCard("homematicip-device-status-card", {
      [DEVICES]: { devices },
    });

    expect(queryAll(card, ".item-row")).toHaveLength(10);
    expect(textOf(card)).toContain("12 Problems");
  });
});

describe("messages card acknowledge", () => {
  const ws = {
    [SERVICE]: { messages: [message] },
    [ALARMS]: { alarms: [alarm] },
    [ACK_SERVICE]: { success: true },
    [ACK_ALARM]: { success: true },
  };

  /** Press the button of the alarm (0) or the service message (1). */
  async function acknowledge(card: Card, index: number): Promise<void> {
    queryAll(card, ".item-action ha-icon-button")[index].dispatchEvent(new Event("click"));
    await vi.advanceTimersByTimeAsync(10);
  }

  it.each([
    [0, ACK_ALARM, "Kitchen", "Smoke detected"],
    [1, ACK_SERVICE, "Hall", "Low battery"],
  ])("asks before it clears message %i", async (index, command, device, text) => {
    const ask = vi.fn((_question: string) => false);
    vi.stubGlobal("confirm", ask);
    const { card, hass } = await mountCard("homematicip-messages-card", ws);

    await acknowledge(card, index);
    expect(ask.mock.calls[0][0]).toContain(device);
    expect(ask.mock.calls[0][0]).toContain(text);
    expect(hass.sentOf(command)).toHaveLength(0);

    ask.mockReturnValue(true);
    await acknowledge(card, index);
    expect(hass.sentOf(command)).toHaveLength(1);
    expect(textOf(card)).not.toContain(text);
  });

  it.each([
    [refusal, "en", "You don't have permission to acknowledge messages."],
    [refusal, "de", "Sie haben keine Berechtigung, Meldungen zu quittieren."],
    [new Error("offline"), "en", "Failed to acknowledge: offline"],
  ])("shows why it failed: %j (%s)", async (error, language, text) => {
    vi.stubGlobal("confirm", () => true);
    const { card, hass } = await mountCard("homematicip-messages-card", ws, { language });
    hass.failWith(ACK_ALARM, error);

    await acknowledge(card, 0);

    expect(textOf(card)).toContain(text);
    expect(textOf(card)).toContain("Smoke detected");
  });
});
