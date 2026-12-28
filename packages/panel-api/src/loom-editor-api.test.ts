import { describe, expect, it, vi } from "vitest";

import { createHass } from "@hmip/test-utils";

import {
  createLoomEditorTransport,
  getLoomEditorManifest,
  loomEditorRequest,
  subscribeLoomEditorStream,
} from "./loom-editor-api";
import type { HassConnection, HomeAssistant } from "./types";

const MANIFEST = "homematicip_local/loom/editor/manifest";
const REQUEST = "homematicip_local/loom/editor/request";

describe("loom editor relay", () => {
  it("asks the entry's relay for the manifest", async () => {
    const hass = createHass({
      ws: { [MANIFEST]: { available: true, module_url: "/homematicip_local/loom-editor/e/h.js" } },
    });

    const manifest = await getLoomEditorManifest(hass, "entry-1");

    expect(manifest.module_url).toBe("/homematicip_local/loom-editor/e/h.js");
    expect(hass.lastSent(MANIFEST)).toEqual({ type: MANIFEST, entry_id: "entry-1" });
  });

  it("forwards method, path, query, headers and body unchanged", async () => {
    const hass = createHass({ ws: { [REQUEST]: { status: 200, body: { ok: true } } } });

    await loomEditorRequest(hass, "entry-1", {
      method: "PUT",
      path: "/devices/A/paramsets/MASTER",
      query: { channel: "1" },
      headers: { "X-Edit-Token": "t" },
      body: { values: { X: 1 } },
    });

    expect(hass.lastSent(REQUEST)).toEqual({
      type: REQUEST,
      entry_id: "entry-1",
      method: "PUT",
      path: "/devices/A/paramsets/MASTER",
      query: { channel: "1" },
      headers: { "X-Edit-Token": "t" },
      body: { values: { X: 1 } },
    });
  });

  it("sends no body key for a call without a body", async () => {
    const hass = createHass({ ws: { [REQUEST]: { status: 200 } } });

    await loomEditorRequest(hass, "entry-1", {
      method: "GET",
      path: "/devices",
      query: {},
      headers: {},
    });

    expect("body" in hass.lastSent(REQUEST)).toBe(false);
  });

  it("resolves with an error status instead of rejecting", async () => {
    // A 423 (no edit lock) is something the editor shows; rejecting would
    // turn it into "daemon not reached".
    const problem = { type: "about:blank", title: "Locked", status: 423 };
    const hass = createHass({ ws: { [REQUEST]: { status: 423, body: problem } } });

    const response = await loomEditorRequest(hass, "entry-1", {
      method: "PUT",
      path: "/devices/A/paramsets/MASTER",
      query: {},
      headers: {},
      body: {},
    });

    expect(response).toEqual({ status: 423, body: problem });
  });

  it("rejects when the relay refuses the call", async () => {
    const hass = createHass();
    hass.failWith(REQUEST, new Error("route_refused"));

    await expect(
      loomEditorRequest(hass, "entry-1", { method: "GET", path: "/x", query: {}, headers: {} }),
    ).rejects.toThrow("route_refused");
  });

  it("rejects with an Error when Home Assistant answers with its error object", async () => {
    const hass = createHass();
    hass.failWith(REQUEST, {
      code: "central_unresolved",
      message: "no central of the daemon reports CCU serial 'X'",
    });

    const failure = await loomEditorRequest(hass, "entry-1", {
      method: "GET",
      path: "/devices/A",
      query: {},
      headers: {},
    }).catch((err: unknown) => err);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe("no central of the daemon reports CCU serial 'X'");
  });

  it("reads the current hass on every call of the transport", async () => {
    const first = createHass({ ws: { [REQUEST]: { status: 200 } } });
    const second = createHass({ ws: { [REQUEST]: { status: 200 } } });
    let current = first;
    const transport = createLoomEditorTransport(() => current, "entry-1");

    await transport.request({ method: "GET", path: "/devices", query: {}, headers: {} });
    current = second;
    await transport.request({ method: "GET", path: "/info", query: {}, headers: {} });

    expect(first.sentOf(REQUEST).map((m) => m.path)).toEqual(["/devices"]);
    expect(second.sentOf(REQUEST).map((m) => m.path)).toEqual(["/info"]);
    expect(second.lastSent(REQUEST).entry_id).toBe("entry-1");
  });
});

const SUBSCRIBE = "homematicip_local/loom/editor/subscribe";

/** A connection that records subscriptions and lets a test push events and reconnects. */
function fakeConnection(options: { reject?: Error } = {}) {
  const subscriptions: { message: Record<string, unknown>; callback: (m: unknown) => void }[] = [];
  const ready = new Set<() => void>();
  const unsubscribed: Record<string, unknown>[] = [];
  let confirm: (() => void) | null = null;
  const connection: HassConnection = {
    subscribeMessage<T>(callback: (m: T) => void, message: Record<string, unknown>) {
      if (options.reject) return Promise.reject(options.reject);
      subscriptions.push({ message, callback: callback as (m: unknown) => void });
      return new Promise<() => Promise<void>>((resolve) => {
        confirm = () =>
          resolve(async () => {
            unsubscribed.push(message);
          });
      });
    },
    addEventListener: (_type, cb) => void ready.add(cb),
    removeEventListener: (_type, cb) => void ready.delete(cb),
  };
  return {
    connection,
    subscriptions,
    unsubscribed,
    confirm: async () => {
      confirm?.();
      await Promise.resolve();
      await Promise.resolve();
    },
    push: (frame: unknown) => subscriptions.at(-1)?.callback(frame),
    reconnect: () => ready.forEach((cb) => cb()),
    readyListeners: () => ready.size,
  };
}

function hassWith(connection: HassConnection): HomeAssistant {
  return { ...createHass(), connection };
}

describe("loom editor event stream", () => {
  it("subscribes to the entry's stream and hands each frame on as sent", async () => {
    const fake = fakeConnection();
    const frames: unknown[] = [];
    const transport = createLoomEditorTransport(() => hassWith(fake.connection), "entry-1");

    transport.subscribe((raw) => frames.push(raw));
    await fake.confirm();
    const frame = { type: "datapoint.value_changed", seq: 3, payload: { central: "ccu" } };
    fake.push(frame);

    expect(fake.subscriptions.map((s) => s.message)).toEqual([
      { type: SUBSCRIBE, entry_id: "entry-1" },
    ]);
    expect(frames).toEqual([frame]);
  });

  it("tells the editor to reload after Home Assistant reconnected", async () => {
    const fake = fakeConnection();
    const frames: unknown[] = [];
    createLoomEditorTransport(() => hassWith(fake.connection), "entry-1").subscribe((raw) =>
      frames.push(raw),
    );
    await fake.confirm();

    fake.reconnect();

    expect(frames).toEqual([{ op: "replay_lost" }]);
  });

  it("closes the subscription and stops listening for reconnects", async () => {
    const fake = fakeConnection();
    const frames: unknown[] = [];
    const close = createLoomEditorTransport(() => hassWith(fake.connection), "entry-1").subscribe(
      (raw) => frames.push(raw),
    );
    await fake.confirm();

    close();
    await Promise.resolve();
    fake.reconnect();

    expect(fake.unsubscribed).toEqual([{ type: SUBSCRIBE, entry_id: "entry-1" }]);
    expect(fake.readyListeners()).toBe(0);
    expect(frames).toEqual([]);
  });

  it("ends a subscription the editor closed before the backend confirmed it", async () => {
    const fake = fakeConnection();
    const close = createLoomEditorTransport(() => hassWith(fake.connection), "entry-1").subscribe(
      () => {},
    );

    close();
    await fake.confirm();
    await Promise.resolve();

    expect(fake.unsubscribed).toEqual([{ type: SUBSCRIBE, entry_id: "entry-1" }]);
    expect(fake.readyListeners()).toBe(0);
  });

  it("leaves the editor without live updates when the relay refuses the stream", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fake = fakeConnection({
      reject: Object.assign(new Error("unavailable"), { code: "unavailable" }),
    });
    const close = createLoomEditorTransport(() => hassWith(fake.connection), "entry-1").subscribe(
      () => {},
    );

    await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
    expect(fake.readyListeners()).toBe(0);
    expect(() => close()).not.toThrow();
    warn.mockRestore();
  });

  it("rejects a direct subscribe without a connection", async () => {
    await expect(subscribeLoomEditorStream(createHass(), "entry-1", () => {})).rejects.toThrow(
      "no WebSocket connection",
    );
  });
});
