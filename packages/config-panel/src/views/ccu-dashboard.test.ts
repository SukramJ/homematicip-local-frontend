import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  answerDialog,
  createHass,
  deepQueryAll,
  installDialogStub,
  mount,
  settle,
  textOf,
  update,
  type FakeHass,
  type WsMessage,
  type WsResponse,
} from "@hmip/test-utils";
import type { SignalQualityDevice } from "@hmip/panel-api";

import "./ccu-dashboard";
import type { HmCcuDashboard } from "./ccu-dashboard";

const signalDevices: SignalQualityDevice[] = [
  {
    address: "PEQ0000001",
    name: "Window Contact",
    model: "HM-Sec-SCo",
    interface_id: "ccu-BidCos-RF",
    is_reachable: true,
    rssi_device: null,
    rssi_peer: -48,
    signal_strength: null,
    low_battery: false,
  },
  {
    address: "VCU0000002",
    name: "Wall Switch",
    model: "HmIP-BSM",
    interface_id: "ccu-HmIP-RF",
    is_reachable: true,
    rssi_device: -65,
    rssi_peer: null,
    signal_strength: -65,
    low_battery: null,
  },
];

/** Mount the dashboard on its signal quality tab with `signalDevices` loaded. */
async function mountSignalTab(): Promise<HmCcuDashboard> {
  const hass = createHass({
    ws: {
      "homematicip_local/ccu/get_system_information": { name: "CCU" },
      "homematicip_local/ccu/get_install_mode_status": {
        hmip: { active: false },
        bidcos: { active: false },
      },
      "homematicip_local/ccu/get_signal_quality": { devices: signalDevices },
      "homematicip_local/ccu/get_firmware_overview": { devices: [] },
      "homematicip_local/ccu/get_inbox_devices": { devices: [] },
      "homematicip_local/ccu/get_service_messages": { messages: [] },
      "homematicip_local/ccu/get_alarm_messages": { alarms: [] },
    },
  });
  return mount<HmCcuDashboard>("hm-ccu-dashboard", {
    hass,
    entryId: "entry-1",
    _subTab: "signal",
  } as Partial<HmCcuDashboard>);
}

/** The cell texts of the row rendered for `name`. */
function rowCells(dashboard: HmCcuDashboard, name: string): string[] {
  const row = deepQueryAll(dashboard, "tbody tr").find(
    (tr) => tr.querySelector(".device-name")?.textContent?.trim() === name,
  );
  expect(row, `row for ${name}`).toBeDefined();
  return [...row!.querySelectorAll("td")].map((td) => textOf(td));
}

describe("hm-ccu-dashboard signal quality", () => {
  it("shows RSSI Device and RSSI Peer in separate columns", async () => {
    const dashboard = await mountSignalTab();

    const headers = deepQueryAll(dashboard, "thead th").map((th) => textOf(th));
    expect(headers.some((h) => h.includes("RSSI Device"))).toBe(true);
    expect(headers.some((h) => h.includes("RSSI Peer"))).toBe(true);

    // BidCos-RF: RSSI_DEVICE invalid, RSSI_PEER valid.
    const bidcos = rowCells(dashboard, "Window Contact");
    expect(bidcos[4]).toBe("—");
    expect(bidcos[5]).toBe("-48");

    // HmIP-RF: only RSSI_DEVICE.
    const hmip = rowCells(dashboard, "Wall Switch");
    expect(hmip[4]).toBe("-65");
    expect(hmip[5]).toBe("—");
  });
});

describe("hm-ccu-dashboard with several entries", () => {
  const INBOX = "homematicip_local/ccu/get_inbox_devices";
  const ACCEPT = "homematicip_local/ccu/accept_inbox_device";
  const INSTALL_MODE = "homematicip_local/ccu/get_install_mode_status";
  const SYSTEM = "homematicip_local/ccu/get_system_information";

  const idle = {
    hmip: { available: true, active: false, remaining_seconds: null },
    bidcos: { available: false, active: false, remaining_seconds: null },
  };

  const inboxDevice = (name: string) => ({
    device_id: "1",
    address: "000ABC",
    name,
    device_type: "HmIP-BSM",
    interface: "HmIP-RF",
  });

  /** Every answer names the entry it is for; `overrides` replaces some. */
  const createBackend = (overrides: Record<string, WsResponse> = {}): FakeHass =>
    createHass({
      ws: {
        [SYSTEM]: { name: "CCU", hostname: "ccu", available_interfaces: [] },
        [INSTALL_MODE]: idle,
        "homematicip_local/ccu/get_signal_quality": { devices: [] },
        "homematicip_local/ccu/get_firmware_overview": { devices: [] },
        [INBOX]: (m: WsMessage) => ({ devices: [inboxDevice(`Device of ${m.entry_id}`)] }),
        "homematicip_local/ccu/get_service_messages": { messages: [] },
        "homematicip_local/ccu/get_alarm_messages": { alarms: [] },
        [ACCEPT]: { success: true },
        ...overrides,
      },
    });

  const view = (hass: FakeHass) =>
    mount<HmCcuDashboard>("hm-ccu-dashboard", {
      hass,
      entryId: "entry-1",
      _subTab: "pairing",
    } as Partial<HmCcuDashboard>);

  beforeAll(installDialogStub);
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll("dialog").forEach((dialog) => dialog.remove());
  });

  it("drops an answer for the entry left behind", async () => {
    let answer: (value: unknown) => void = () => {};
    const hass = createBackend({
      [SYSTEM]: (m: WsMessage) =>
        m.entry_id === "entry-1"
          ? new Promise((resolve) => (answer = resolve))
          : { name: "Second", hostname: "ccu", available_interfaces: [] },
    });
    const el = await view(hass);
    await update(el, { entryId: "entry-2" });
    answer({ name: "First", hostname: "ccu", available_interfaces: [] });
    await settle(el);

    expect(textOf(el)).toContain("Device of entry-2");
    expect(textOf(el)).not.toContain("Device of entry-1");
  });

  it("shows no rows of the entry left behind while the next one loads", async () => {
    const hass = createBackend();
    const el = await view(hass);
    expect(textOf(el)).toContain("Device of entry-1");

    hass.respond(SYSTEM, () => new Promise(() => {}));
    await update(el, { entryId: "entry-2" });

    expect(textOf(el)).not.toContain("Device of entry-1");
  });

  it("sends an action to the entry its row came from", async () => {
    const hass = createBackend();
    const el = await view(hass);
    const accept = deepQueryAll(el, "ha-button").find((b) => textOf(b) === "Accept")!;
    accept.dispatchEvent(new Event("click"));
    await update(el, { entryId: "entry-2" });
    answerDialog(true);
    await settle(el);

    expect(hass.lastSent(ACCEPT).entry_id).toBe("entry-1");
    expect(textOf(el)).toContain("Device of entry-2");
    expect(textOf(el)).not.toContain("Device of entry-1");
  });

  it("asks for the install mode again only after the previous answer", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let answer: (value: unknown) => void = () => {};
    const active = { ...idle, hmip: { ...idle.hmip, active: true, remaining_seconds: 50 } };
    const hass = createBackend({ [INSTALL_MODE]: active });
    const el = await view(hass);
    hass.respond(INSTALL_MODE, () => new Promise((resolve) => (answer = resolve)));
    const before = hass.sentOf(INSTALL_MODE).length;

    await vi.advanceTimersByTimeAsync(5000);
    expect(hass.sentOf(INSTALL_MODE)).toHaveLength(before + 1);

    answer(active);
    await vi.advanceTimersByTimeAsync(1100);
    expect(hass.sentOf(INSTALL_MODE)).toHaveLength(before + 2);

    el.remove();
    answer(active);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(hass.sentOf(INSTALL_MODE)).toHaveLength(before + 2);
  });
});
