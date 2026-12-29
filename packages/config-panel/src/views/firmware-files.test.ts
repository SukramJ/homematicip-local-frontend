import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  click,
  createHass,
  eventSpy,
  mount,
  query,
  queryAll,
  queryOrThrow,
  settle,
  textOf,
  update,
} from "@hmip/test-utils";
import type { FakeHass } from "@hmip/test-utils";
import type { FirmwareFile, FirmwareOffer } from "@hmip/panel-api";

import "./firmware-files";
import type { HmFirmwareFiles } from "./firmware-files";

const CCU = "homematicip_local/ccu";
const LIST = `${CCU}/list_firmware_files`;
const CHANGELOG = `${CCU}/get_firmware_changelog`;
const UPLOAD = `${CCU}/upload_firmware_file`;
const DELETE = `${CCU}/delete_firmware_file`;
const OFFERS = `${CCU}/list_firmware_offers`;
const DOWNLOAD = `${CCU}/download_firmware_offer`;

const file = (overrides: Partial<FirmwareFile> = {}): FirmwareFile => ({
  id: "321",
  name: "HmIP-SWDO-I",
  version: "1.18.10",
  min_system_version: "3.65.11",
  ...overrides,
});

const offer = (overrides: Partial<FirmwareOffer> = {}): FirmwareOffer => ({
  name: "HmIP-SAM",
  version: "1.4.6",
  installed_version: "1.4.0",
  device_count: 2,
  stored: false,
  ...overrides,
});

const view = (hass: FakeHass): Promise<HmFirmwareFiles> =>
  mount<HmFirmwareFiles>("hm-firmware-files", { hass, entryId: "entry-1" });

const names = (el: HmFirmwareFiles): string[] =>
  queryAll<HTMLElement>(el, "table.files tr[data-id] td:first-child").map((td) => textOf(td));

const toasts = (el: HmFirmwareFiles) => eventSpy<{ message: string }>(el, "hass-notification");

async function choose(el: HmFirmwareFiles, chosen: File): Promise<void> {
  const input = queryOrThrow<HTMLInputElement>(el, "input[type=file]");
  Object.defineProperty(input, "files", { value: [chosen], configurable: true });
  input.dispatchEvent(new Event("change"));
  await settle(el);
}

// jsdom has no modal dialogs.
beforeEach(() => {
  Object.assign(HTMLDialogElement.prototype, { showModal: () => {}, close: () => {} });
});

afterEach(() => {
  document.querySelectorAll("dialog").forEach((d) => d.remove());
});

describe("hm-firmware-files", () => {
  it("lists the stored files by name and asks eQ-3 nothing on its own", async () => {
    const hass = createHass({
      ws: {
        [LIST]: { files: [file(), file({ id: "7", name: "HM-A", min_system_version: null })] },
      },
    });
    const el = await view(hass);
    expect(names(el)).toEqual(["HM-A", "HmIP-SWDO-I"]);
    expect(hass.sent).toEqual([{ type: LIST, entry_id: "entry-1" }]);
  });

  it("says that there are none, or why they cannot be read", async () => {
    const hass = createHass({ ws: { [LIST]: { files: [] } } });
    const el = await view(hass);
    expect(textOf(queryOrThrow(el, ".empty-state"))).toBe(
      "The CCU stores no device firmware files.",
    );

    hass.failWith(LIST, { code: "forbidden", message: "create an admin token" });
    await update(el, { entryId: "entry-2" });
    await settle(el);
    expect(textOf(queryOrThrow(el, ".error"))).toBe("create an admin token");

    hass.respond(LIST, { files: [file()] });
    await click(queryOrThrow(el, ".retry"), el);
    expect(names(el)).toEqual(["HmIP-SWDO-I"]);
  });

  it("uploads through Home Assistant and shows the new list", async () => {
    const stored: FirmwareFile[] = [];
    const hass = createHass({
      ws: {
        [LIST]: () => ({ files: [...stored] }),
        [UPLOAD]: () => {
          stored.push(file());
          return { file: file(), refresh_failed: ["BidCos-RF"] };
        },
      },
    });
    const fetchWithAuth = vi.fn(async (_path: string, _init?: RequestInit) =>
      Response.json({ file_id: "up-1" }),
    );
    Object.assign(hass, { fetchWithAuth });
    const el = await view(hass);
    const shown = toasts(el);
    const chosen = new File(["x"], "fw.tgz");
    await choose(el, chosen);

    expect(fetchWithAuth.mock.calls[0][0]).toBe("/api/file_upload");
    expect((fetchWithAuth.mock.calls[0][1]!.body as FormData).get("file")).toBe(chosen);
    expect(hass.lastSent(UPLOAD)).toEqual({ type: UPLOAD, entry_id: "entry-1", upload_id: "up-1" });
    expect(names(el)).toEqual(["HmIP-SWDO-I"]);
    expect(shown[0].detail.message).toBe(
      "Firmware 1.18.10 for HmIP-SWDO-I stored on the CCU. " +
        "These interfaces take it up only at their next start: BidCos-RF.",
    );
  });

  it("names the reason of a refusal", async () => {
    const hass = createHass({ ws: { [LIST]: { files: [] } } });
    hass.failWith(UPLOAD, {
      code: "needs_newer_system",
      message: "raw",
      translation_placeholders: { min_system_version: "3.65.11" },
    } as { code: string; message: string });
    Object.assign(hass, { fetchWithAuth: async () => Response.json({ file_id: "up-1" }) });
    const el = await view(hass);
    const shown = toasts(el);
    await choose(el, new File(["x"], "fw.tgz"));
    Object.assign(hass, { fetchWithAuth: async () => new Response("", { status: 413 }) });
    await choose(el, new File(["x"], "fw.tgz"));
    hass.failWith(UPLOAD, { code: "firmware_failed", message: "raw" });
    Object.assign(hass, { fetchWithAuth: async () => Response.json({ file_id: "up-1" }) });
    await choose(el, new File(["x"], "fw.tgz"));
    expect(shown.map((t) => t.detail.message)).toEqual([
      "The file needs CCU firmware 3.65.11 or newer.",
      "The file is too large.",
      "raw",
    ]);
    expect(queryOrThrow<HTMLElement & { disabled: boolean }>(el, ".upload").disabled).toBe(false);
  });

  it("deletes only after the confirmation", async () => {
    const hass = createHass({
      ws: { [LIST]: { files: [file()] }, [DELETE]: { file: file(), refresh_failed: [] } },
    });
    const el = await view(hass);
    const button = queryOrThrow(el, "ha-button.destructive");

    await click(button, el);
    document.querySelector<HTMLElement>("dialog .dismiss")!.click();
    await settle(el);
    expect(hass.sentOf(DELETE)).toEqual([]);

    await click(button, el);
    document.querySelector<HTMLElement>("dialog .confirm")!.click();
    await settle(el);
    expect(hass.lastSent(DELETE)).toEqual({ type: DELETE, entry_id: "entry-1", file_id: "321" });
  });

  it("opens and closes a changelog", async () => {
    const hass = createHass({ ws: { [LIST]: { files: [file()] }, [CHANGELOG]: { text: "" } } });
    const el = await view(hass);
    const button = queryOrThrow(el, ".changelog-button");
    await click(button, el);
    expect(textOf(queryOrThrow(el, "pre"))).toBe("This file has no changelog.");
    await click(button, el);
    expect(query(el, "pre")).toBeNull();
    hass.respond(CHANGELOG, { text: "Version 1" });
    await click(button, el);
    expect(textOf(queryOrThrow(el, "pre"))).toBe("Version 1");
  });

  it("searches on a click and fetches an offer", async () => {
    const hass = createHass({
      ws: {
        [LIST]: { files: [] },
        [OFFERS]: { offers: [offer(), offer({ name: "HmIP-FDT", stored: true })] },
        [DOWNLOAD]: { file: file({ name: "HMIP-SAM", version: "1.4.6" }), refresh_failed: [] },
      },
    });
    const el = await view(hass);
    await click(queryOrThrow(el, ".search"), el);
    expect(queryAll(el, "table.offers ha-button")).toHaveLength(1);
    await click(queryOrThrow(el, 'tr[data-name="HmIP-SAM"] ha-button'), el);
    expect(hass.lastSent(DOWNLOAD)).toEqual({
      type: DOWNLOAD,
      entry_id: "entry-1",
      name: "HmIP-SAM",
    });
    expect(queryAll(el, "table.offers ha-button")).toHaveLength(0);
  });

  it("drops the list of the entry left behind", async () => {
    let answer: (value: unknown) => void = () => {};
    const hass = createHass({
      ws: {
        [LIST]: (m: { entry_id?: unknown }) =>
          m.entry_id === "entry-1"
            ? new Promise((resolve) => (answer = resolve))
            : { files: [file({ name: "second" })] },
      },
    });
    const el = await view(hass);
    await update(el, { entryId: "entry-2" });
    await settle(el);
    answer({ files: [file({ name: "first" })] });
    await settle(el);
    expect(names(el)).toEqual(["second"]);
  });
});
