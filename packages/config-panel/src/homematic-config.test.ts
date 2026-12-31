import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  answerDialog,
  createHass,
  deepQuery,
  deviceInfo,
  eventSpy,
  featureOverview,
  formSchema,
  installDialogStub,
  mount,
  optionsOf,
  selectOption,
  settle,
  userPermissions,
  type FakeHass,
  type WsMessage,
} from "@hmip/test-utils";

import "./homematic-config";
import type { HomematicConfigPanel } from "./homematic-config";
import { HmLoomDeviceEditor } from "./views/loom-device-editor";

const ENTRIES = "config_entries/get";
const PERMISSIONS = "homematicip_local/config/get_user_permissions";
const MANIFEST = "homematicip_local/loom/editor/manifest";
const LIST_DEVICES = "homematicip_local/config/list_devices";

class FakeLoomEditor extends HTMLElement {
  transport?: unknown;
  address = "";
  channel?: number;
  sub?: string;
  locale = "";
  dark = false;
  skin = "";
}
customElements.define("loom-device-editor", FakeLoomEditor);

/**
 * Gives the fake element the accessors an editor from openccu-loom 0.111.0
 * on carries for its link pages; without them it stands for an older one.
 */
function withLinkPages(): () => void {
  for (const name of ["link", "linkWizard"]) {
    const store = new WeakMap<object, unknown>();
    Object.defineProperty(FakeLoomEditor.prototype, name, {
      configurable: true,
      get() {
        return store.get(this) ?? null;
      },
      set(v: unknown) {
        store.set(this, v);
      },
    });
  }
  return () => {
    delete (FakeLoomEditor.prototype as unknown as Record<string, unknown>).link;
    delete (FakeLoomEditor.prototype as unknown as Record<string, unknown>).linkWizard;
  };
}

function navigate(view: HTMLElement, route: string): void {
  view.dispatchEvent(
    new CustomEvent("loom-navigate", { detail: { route }, bubbles: true, composed: true }),
  );
}

interface Entry {
  id: string;
  backend: string;
  isAdmin?: boolean;
  editor?: boolean;
  permissionsFail?: boolean;
  firmwareFiles?: boolean;
  /** What `loom/editor/manifest` rejects with for this entry, in `callWS`'s shape. */
  manifestRejects?: unknown;
}

function hassFor(entries: Entry[]): FakeHass {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return createHass({
    ws: {
      [ENTRIES]: entries.map((e) => ({
        entry_id: e.id,
        domain: "homematicip_local",
        state: "loaded",
        title: `Title ${e.id}`,
      })),
      [PERMISSIONS]: (m: WsMessage) => {
        const entry = byId.get(m.entry_id as string)!;
        if (entry.permissionsFail) throw new Error("get_user_permissions failed");
        return userPermissions({
          backend: entry.backend,
          is_admin: entry.isAdmin ?? true,
          ...(entry.firmwareFiles === undefined ? {} : { firmware_files: entry.firmwareFiles }),
        });
      },
      // Like the relay: it answers for loom entries only (`_get_relay`,
      // homematicip_local `loom_editor.py`). `callWS` rejects with the
      // server's `{code, message}` (home-assistant-js-websocket `Connection`).
      [MANIFEST]: (m: WsMessage) => {
        const entry = byId.get(m.entry_id as string)!;
        if (entry.manifestRejects !== undefined) throw entry.manifestRejects;
        if (entry.backend !== "openccu-loom") {
          throw { code: "not_supported", message: "openccu-loom entries only" };
        }
        return {
          available: entry.editor ?? true,
          module_url: "/homematicip_local/loom-editor/x/h.js",
        };
      },
      "homematicip_local/ccu/list_firmware_files": { files: [] },
      [LIST_DEVICES]: { devices: [deviceInfo({ address: "000ABCDE", name: "Lampe" })] },
    },
  });
}

async function mountPanel(hass: FakeHass): Promise<HomematicConfigPanel> {
  const panel = await mount<HomematicConfigPanel>("homematic-config", {
    hass,
    panel: { config: {} },
  });
  await vi.waitFor(() => expect(hass.sentOf(PERMISSIONS).length).toBeGreaterThan(0));
  await panel.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  return panel;
}

const pickerValues = (panel: HomematicConfigPanel): string[] => {
  const select = panel.renderRoot.querySelector(".entry-selector ha-select");
  return select ? optionsOf(select).map((o) => o.value) : [];
};

/** Selects a device in the list, as a click on its row does. */
async function selectDevice(panel: HomematicConfigPanel, address: string): Promise<void> {
  const list = await vi.waitFor(() => {
    const el = panel.renderRoot.querySelector("hm-device-list");
    expect(el).not.toBeNull();
    return el!;
  });
  list.dispatchEvent(
    new CustomEvent("device-selected", {
      detail: { device: address, interfaceId: "x-HmIP-RF" },
      bubbles: true,
      composed: true,
    }),
  );
  await panel.updateComplete;
}

const tabLabels = (panel: HomematicConfigPanel): string[] =>
  [...panel.renderRoot.querySelectorAll(".tab")].map((t) => t.textContent?.trim() ?? "");

/** Picks an entry in the picker, as choosing it in the drop-down does. */
async function pickEntry(panel: HomematicConfigPanel, entryId: string): Promise<void> {
  const select = await vi.waitFor(() => {
    const el = panel.renderRoot.querySelector(".entry-selector ha-select");
    expect(el).not.toBeNull();
    return el!;
  });
  selectOption(select, entryId);
  await panel.updateComplete;
}

async function editorView(panel: HomematicConfigPanel): Promise<HmLoomDeviceEditor> {
  return vi.waitFor(() => {
    const el = panel.renderRoot.querySelector<HmLoomDeviceEditor>("hm-loom-device-editor");
    expect(el).not.toBeNull();
    return el!;
  });
}

let loadModule: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  loadModule = vi.spyOn(HmLoomDeviceEditor.prototype, "loadModule").mockResolvedValue({});
});

afterEach(() => {
  loadModule.mockRestore();
});

describe("homematic-config on loom entries", () => {
  it("offers a loom entry next to a CCU entry", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        { id: "loom", backend: "openccu-loom" },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
  });

  it("leaves out a loom entry for a non-admin and one whose daemon has no editor", async () => {
    const hass = hassFor([
      { id: "ccu", backend: "CCU", isAdmin: false },
      { id: "loom-user", backend: "openccu-loom", isAdmin: false },
      { id: "loom-old", backend: "openccu-loom", editor: false },
      { id: "loom", backend: "openccu-loom" },
    ]);
    const panel = await mountPanel(hass);

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
    // The relay is admin-only: a non-admin's entry is decided without asking it.
    expect(hass.sentOf(MANIFEST).map((m) => m.entry_id)).not.toContain("loom-user");
  });

  it("opens the daemon's editor for a device of a loom entry", async () => {
    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));

    await selectDevice(panel, "000ABCDE");

    const view = await editorView(panel);
    expect(view.entryId).toBe("loom");
    expect(view.address).toBe("000ABCDE");
    expect(panel.renderRoot.querySelector("hm-device-detail")).toBeNull();
    expect(window.location.hash).toContain("view=loom-editor");
    // The editor shows its own breadcrumb; a second one above it is noise.
    expect(panel.renderRoot.querySelector("hm-breadcrumb")).toBeNull();
  });

  it("keeps the Lit device page for a CCU entry", async () => {
    const panel = await mountPanel(hassFor([{ id: "ccu", backend: "CCU" }]));

    await selectDevice(panel, "000ABCDE");

    await vi.waitFor(() =>
      expect(panel.renderRoot.querySelector("hm-device-detail")).not.toBeNull(),
    );
    expect(panel.renderRoot.querySelector("hm-loom-device-editor")).toBeNull();
    expect(panel.renderRoot.querySelector("hm-breadcrumb")).not.toBeNull();
  });

  it("follows the editor's link to another device's tab", async () => {
    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
    await selectDevice(panel, "000ABCDE");
    const view = await editorView(panel);

    view.dispatchEvent(
      new CustomEvent("loom-navigate", {
        detail: { route: "#/devices/000FFFFF/channels/2?tab=schedule" },
        bubbles: true,
        composed: true,
      }),
    );
    await panel.updateComplete;

    expect(view.address).toBe("000FFFFF");
    expect(view.channel).toBe(2);
    expect(view.sub).toBe("schedule");
    expect(window.location.hash).toContain("sub=schedule");
  });

  describe("with an editor that ships the link pages", () => {
    let restore: () => void;
    beforeEach(() => {
      restore = withLinkPages();
    });
    afterEach(() => restore());

    it("opens a link's profile page in the editor and keeps it in the URL", async () => {
      const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
      await selectDevice(panel, "000ABCDE");
      const view = await editorView(panel);
      const toasts = eventSpy<{ message: string }>(panel, "hass-notification");

      navigate(view, "#/links/000BBBBB%3A1/000CCCCC%3A2");
      await panel.updateComplete;

      expect(view.address).toBe("000BBBBB");
      expect(view.link).toEqual({ sender: "000BBBBB:1", receiver: "000CCCCC:2" });
      expect(view.linkWizard).toBeUndefined();
      const hash = new URLSearchParams(window.location.hash.slice(1));
      expect(hash.get("sender")).toBe("000BBBBB:1");
      expect(hash.get("receiver")).toBe("000CCCCC:2");
      expect(toasts).toEqual([]);
    });

    it("opens the link wizard with its query, and a move to the device leaves it", async () => {
      const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
      await selectDevice(panel, "000ABCDE");
      const view = await editorView(panel);

      navigate(view, "#/links/new?sender=000ABCDE%3A1");
      await panel.updateComplete;
      expect(view.linkWizard).toBe("sender=000ABCDE%3A1");
      expect(view.link).toBeUndefined();
      expect(new URLSearchParams(window.location.hash.slice(1)).get("wizard")).toBe(
        "sender=000ABCDE%3A1",
      );

      // The wizard's way out (Create, Cancel) is the device's links tab.
      navigate(view, "#/devices/000ABCDE?tab=links");
      await panel.updateComplete;
      expect(view.linkWizard).toBeUndefined();
      expect(view.sub).toBe("links");
      expect(window.location.hash).not.toContain("wizard=");
    });

    it("restores a link's profile page and the wizard from the URL", async () => {
      window.history.replaceState(
        null,
        "",
        "/#view=loom-editor&entry=loom&device=000BBBBB&sender=000BBBBB%3A1&receiver=000CCCCC%3A2",
      );
      const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
      const view = await editorView(panel);
      expect(view.link).toEqual({ sender: "000BBBBB:1", receiver: "000CCCCC:2" });

      window.history.replaceState(
        null,
        "",
        "/#view=loom-editor&entry=loom&device=000ABCDE&wizard=device%3D000ABCDE",
      );
      const again = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
      const view2 = await editorView(again);
      expect(view2.linkWizard).toBe("device=000ABCDE");
      expect(view2.link).toBeUndefined();
    });
  });

  it("lands a link route on the device's links and says why when the editor predates the link pages", async () => {
    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
    await selectDevice(panel, "000ABCDE");
    const view = await editorView(panel);
    const toasts = eventSpy<{ message: string }>(panel, "hass-notification");

    navigate(view, "#/links/000BBBBB%3A1/000CCCCC%3A2");
    await panel.updateComplete;

    expect(view.address).toBe("000BBBBB");
    expect(view.sub).toBe("links");
    expect(view.link).toBeUndefined();
    expect(toasts.map((t) => t.detail.message)).toEqual([expect.stringContaining("0.111.0")]);
  });

  it("goes back to the device list for the editor's devices route", async () => {
    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));
    await selectDevice(panel, "000ABCDE");
    const view = await editorView(panel);

    view.dispatchEvent(
      new CustomEvent("loom-navigate", {
        detail: { route: "#/devices" },
        bubbles: true,
        composed: true,
      }),
    );
    await panel.updateComplete;

    expect(panel.renderRoot.querySelector("hm-device-list")).not.toBeNull();
  });

  it("opens the editor for a Lit device-page link on a loom entry", async () => {
    window.history.replaceState(null, "", "/#view=device-detail&entry=loom&device=000ABCDE");

    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));

    const view = await editorView(panel);
    expect(view.address).toBe("000ABCDE");
  });

  it("restores the editor's channel and sub-page from the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/#view=loom-editor&entry=loom&device=000ABCDE&channel=3&sub=links",
    );

    const panel = await mountPanel(hassFor([{ id: "loom", backend: "openccu-loom" }]));

    const view = await editorView(panel);
    expect(view.channel).toBe(3);
    expect(view.sub).toBe("links");
  });

  it("switches between a CCU and a loom entry in one session", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        { id: "loom", backend: "openccu-loom" },
      ]),
    );

    await pickEntry(panel, "loom");
    // The CCU dashboard tab belongs to the CCU entry only.
    await vi.waitFor(() => expect(tabLabels(panel)).toEqual(["Devices", "Integration"]));
    await selectDevice(panel, "000ABCDE");
    const view = await editorView(panel);
    expect(view.entryId).toBe("loom");
    view.dispatchEvent(
      new CustomEvent("loom-navigate", {
        detail: { route: "#/devices" },
        bubbles: true,
        composed: true,
      }),
    );
    await panel.updateComplete;

    await pickEntry(panel, "ccu");
    await vi.waitFor(() => expect(tabLabels(panel)).toEqual(["Devices", "Integration", "OpenCCU"]));
    await selectDevice(panel, "000ABCDE");
    const detail = await vi.waitFor(() => {
      const el = panel.renderRoot.querySelector("hm-device-detail");
      expect(el).not.toBeNull();
      return el!;
    });
    expect(panel.renderRoot.querySelector("hm-loom-device-editor")).toBeNull();
    expect(window.location.hash).toContain("entry=ccu");
    detail.dispatchEvent(new CustomEvent("back"));
    await panel.updateComplete;

    await pickEntry(panel, "loom");
    await selectDevice(panel, "000FFFFF");
    const again = await editorView(panel);
    expect(again.entryId).toBe("loom");
    expect(again.address).toBe("000FFFFF");
    expect(panel.renderRoot.querySelector("hm-device-detail")).toBeNull();
  });

  it("opens the editor for a loom entry whose permissions call failed", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        { id: "loom", backend: "openccu-loom", permissionsFail: true },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
    await pickEntry(panel, "loom");
    await selectDevice(panel, "000ABCDE");

    expect((await editorView(panel)).entryId).toBe("loom");
  });

  it("keeps a CCU entry whose permissions call failed on the panel's own pages", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU", permissionsFail: true },
        { id: "loom", backend: "openccu-loom" },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
    await pickEntry(panel, "ccu");
    await selectDevice(panel, "000ABCDE");

    await vi.waitFor(() =>
      expect(panel.renderRoot.querySelector("hm-device-detail")).not.toBeNull(),
    );
    expect(panel.renderRoot.querySelector("hm-loom-device-editor")).toBeNull();
  });

  it("leaves out a loom entry without the editor even when its permissions call failed", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        { id: "loom-old", backend: "openccu-loom", editor: false, permissionsFail: true },
        { id: "loom", backend: "openccu-loom" },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
  });

  it("opens the editor for a loom entry whose permission check failed and daemon is down", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        {
          id: "loom",
          backend: "openccu-loom",
          permissionsFail: true,
          manifestRejects: { code: "unavailable", message: "daemon not reached" },
        },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "loom"]);
    await pickEntry(panel, "loom");
    await selectDevice(panel, "000ABCDE");

    expect((await editorView(panel)).entryId).toBe("loom");
    expect(panel.renderRoot.querySelector("hm-device-detail")).toBeNull();
  });

  it("keeps an entry on the panel's own pages when the connection drops during the check", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "ccu", backend: "CCU" },
        {
          id: "other",
          backend: "openccu-loom",
          permissionsFail: true,
          // A lost connection rejects with a whole result message.
          manifestRejects: {
            type: "result",
            success: false,
            error: { code: 3, message: "Connection lost" },
          },
        },
      ]),
    );

    expect(pickerValues(panel)).toEqual(["ccu", "other"]);
    await pickEntry(panel, "other");
    await selectDevice(panel, "000ABCDE");

    await vi.waitFor(() =>
      expect(panel.renderRoot.querySelector("hm-device-detail")).not.toBeNull(),
    );
  });
});

describe("homematic-config feature overview", () => {
  const FEATURES = "homematicip_local/integration/get_feature_overview";

  const breadcrumbLabels = (panel: HomematicConfigPanel): string[] => {
    const crumb = panel.renderRoot.querySelector("hm-breadcrumb") as
      (HTMLElement & { items: { label: string; view?: string }[] }) | null;
    return crumb ? crumb.items.map((i) => i.label) : [];
  };

  it("opens the overview from the integration dashboard, under the integration tab", async () => {
    window.history.replaceState(null, "", "/#tab=integration&view=integration-dashboard&entry=ccu");
    const hass = hassFor([{ id: "ccu", backend: "CCU" }]);
    hass.respond(FEATURES, featureOverview());
    const panel = await mountPanel(hass);
    const dashboard = await vi.waitFor(() => {
      const el = panel.renderRoot.querySelector("hm-integration-dashboard");
      expect(el).not.toBeNull();
      return el!;
    });

    dashboard.dispatchEvent(
      new CustomEvent("show-feature-overview", { bubbles: true, composed: true }),
    );
    await panel.updateComplete;

    await vi.waitFor(() =>
      expect(panel.renderRoot.querySelector("hm-feature-overview")).not.toBeNull(),
    );
    const hash = new URLSearchParams(window.location.hash.slice(1));
    expect(hash.get("view")).toBe("feature-overview");
    expect(hash.get("tab")).toBe("integration");
    expect(breadcrumbLabels(panel)).toEqual(["Integration", "Backend features"]);
  });

  it("restores the overview from the URL", async () => {
    window.history.replaceState(null, "", "/#tab=integration&view=feature-overview&entry=ccu");
    const hass = hassFor([{ id: "ccu", backend: "CCU" }]);
    hass.respond(FEATURES, featureOverview());
    const panel = await mountPanel(hass);
    await vi.waitFor(() =>
      expect(panel.renderRoot.querySelector("hm-feature-overview")).not.toBeNull(),
    );
    await vi.waitFor(() => expect(hass.sentOf(FEATURES).length).toBeGreaterThan(0));
  });
});

describe("device firmware tab", () => {
  it("shows where the backend offers the files, to administrators", async () => {
    const loom = { id: "loom", backend: "openccu-loom" };
    for (const [entry, shown] of [
      [{ ...loom, firmwareFiles: true }, true],
      [{ ...loom, firmwareFiles: false }, false],
      [loom, false],
      [{ ...loom, firmwareFiles: true, isAdmin: false }, false],
    ] as [Entry, boolean][]) {
      const panel = await mountPanel(hassFor([entry]));
      expect(tabLabels(panel).includes("Device Firmware")).toBe(shown);
      panel.remove();
    }
  });

  it("returns to the devices when the next entry does not offer them", async () => {
    const panel = await mountPanel(
      hassFor([
        { id: "loom", backend: "openccu-loom", firmwareFiles: true },
        { id: "ccu", backend: "CCU", firmwareFiles: false },
      ]),
    );
    await pickEntry(panel, "loom");
    await vi.waitFor(() => {
      const tab = [...panel.renderRoot.querySelectorAll<HTMLElement>(".tab")].find(
        (t) => t.textContent?.trim() === "Device Firmware",
      );
      expect(tab).toBeDefined();
      tab!.click();
    });
    await panel.updateComplete;
    expect(panel.renderRoot.querySelector("hm-firmware-files")).not.toBeNull();
    await pickEntry(panel, "ccu");
    await vi.waitFor(() => expect(panel.renderRoot.querySelector("hm-device-list")).not.toBeNull());
    expect(panel.renderRoot.querySelector("hm-firmware-files")).toBeNull();
  });
});

describe("homematic-config entry switch", () => {
  it("shows the rights of the picked entry, whichever answer comes last", async () => {
    const hass = hassFor([
      { id: "first", backend: "CCU" },
      { id: "second", backend: "CCU" },
    ]);
    const panel = await mountPanel(hass);
    let answerFirst: (value: unknown) => void = () => {};
    hass.respond(PERMISSIONS, (m: WsMessage) =>
      m.entry_id === "first"
        ? new Promise((resolve) => (answerFirst = resolve))
        : userPermissions({ is_admin: false }),
    );

    await pickEntry(panel, "first");
    await pickEntry(panel, "second");
    await settle(panel);
    answerFirst(userPermissions({ is_admin: true }));
    await settle(panel);

    expect(tabLabels(panel)).toEqual(["Devices"]);
  });
});

describe("homematic-config browser back with unsaved changes", () => {
  const CHANNEL = "#tab=devices&view=channel-config&entry=ccu&device=000ABCDE&channel=000ABCDE:1";
  const DEVICE = "#tab=devices&view=device-detail&entry=ccu&device=000ABCDE";

  beforeAll(installDialogStub);
  afterEach(() => document.querySelectorAll("dialog").forEach((dialog) => dialog.remove()));

  /** The panel on a channel's configuration, with one value changed. */
  async function dirtyPanel(): Promise<HomematicConfigPanel> {
    window.history.replaceState(null, "", `/${CHANNEL}`);
    const hass = hassFor([{ id: "ccu", backend: "CCU" }]);
    hass.respond("homematicip_local/config/get_form_schema", formSchema());
    hass.respond("homematicip_local/config/session_open", { success: true });
    hass.respond("homematicip_local/config/session_set", { validation_errors: {} });
    const panel = await mountPanel(hass);
    const form = await vi.waitFor(() => {
      const el = deepQuery(panel, "hm-config-form");
      expect(el).not.toBeNull();
      return el!;
    });
    form.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { parameterId: "GLOBAL_BUTTON_LOCK", value: true, currentValue: false },
      }),
    );
    await settle(panel);
    return panel;
  }

  async function goBack(panel: HomematicConfigPanel): Promise<void> {
    window.history.replaceState(null, "", `/${DEVICE}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await settle(panel);
  }

  it("stays on the page, address included, unless the changes are discarded", async () => {
    const panel = await dirtyPanel();
    await goBack(panel);
    expect(deepQuery(panel, "hm-channel-config")).not.toBeNull();

    answerDialog(false);
    await settle(panel);

    expect(deepQuery(panel, "hm-channel-config")).not.toBeNull();
    expect(window.location.hash).toContain("view=channel-config");
  });

  it("follows the address once the changes are discarded", async () => {
    const panel = await dirtyPanel();
    await goBack(panel);
    answerDialog(true);
    await settle(panel);

    expect(deepQuery(panel, "hm-device-detail")).not.toBeNull();
    expect(window.location.hash).toContain("view=device-detail");
  });

  it("does not ask on another page of Home Assistant", async () => {
    const panel = await dirtyPanel();
    window.history.replaceState(null, "", "/lovelace/0#view=x");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await settle(panel);

    expect(document.querySelector("dialog")).toBeNull();
  });

  it("asks once, however often back is pressed", async () => {
    const panel = await dirtyPanel();
    await goBack(panel);
    await goBack(panel);

    expect(document.querySelectorAll("dialog")).toHaveLength(1);
  });
});
