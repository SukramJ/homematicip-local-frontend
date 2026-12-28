/**
 * The integration's relay for openccu-loom's device editor component.
 *
 * On the loom backend the panel hosts the daemon's own editor, the
 * `<loom-device-editor>` web component (openccu-loom ADR 0089). The component
 * makes no network call of its own: the panel hands it a transport, and every
 * REST call it makes travels as `homematicip_local/loom/editor/request`, and the
 * daemon's event stream arrives through `homematicip_local/loom/editor/subscribe`.
 * The integration talks to the daemon with the entry's stored credential, so
 * neither the daemon's address nor its token reaches the browser.
 *
 * The commands are admin-only and accept loom entries only
 * (homematicip_local `loom_editor.py`).
 */
import { asError } from "./error-message";
import type { HomeAssistant } from "./types";

/** `homematicip_local/loom/editor/manifest`: whether the entry's daemon serves the editor. */
export interface LoomEditorManifest {
  available: boolean;
  /** Served from Home Assistant's own origin, one URL per entry and module hash. */
  module_url: string | null;
}

/** One REST call of the editor, as the component hands it to its transport. */
export interface LoomEditorRequest {
  method: string;
  /** Below `/api/v1`, without a query string. */
  path: string;
  query: Record<string, string>;
  /** Carries the edit lock (`X-Edit-Token`) a MASTER write needs; must reach the daemon. */
  headers: Record<string, string>;
  /** Decoded JSON; the shape belongs to the daemon route, so it is forwarded undecided. */
  body?: unknown;
}

/** The daemon's answer, for every HTTP status. */
export interface LoomEditorResponse {
  status: number;
  body?: unknown;
}

/**
 * The transport `<loom-device-editor>` takes. `subscribe` hands the editor
 * each frame of the daemon's event stream as the daemon sent it; the
 * component parses frames, pings and resync signals itself.
 */
export interface LoomEditorTransport {
  request(req: LoomEditorRequest): Promise<LoomEditorResponse>;
  /** Delivers each raw frame of the daemon's event stream; returns the closer. */
  subscribe(onFrame: (raw: unknown) => void): () => void;
}

/** The daemon's resync signal: the editor reloads what it shows. */
const REPLAY_LOST = { op: "replay_lost" } as const;

export async function getLoomEditorManifest(
  hass: HomeAssistant,
  entryId: string,
): Promise<LoomEditorManifest> {
  return hass.callWS<LoomEditorManifest>({
    type: "homematicip_local/loom/editor/manifest",
    entry_id: entryId,
  });
}

/**
 * Relays one editor call. Resolves with the daemon's status and body whatever
 * the status is — a 409, 422 or 423 is something the editor shows. Rejects
 * only with the relay's own errors: the daemon was not reached, or the relay
 * refused the call (route outside the manifest, foreign central). The rejection
 * is an `Error`, which is what the component reads its message from.
 */
export async function loomEditorRequest(
  hass: HomeAssistant,
  entryId: string,
  req: LoomEditorRequest,
): Promise<LoomEditorResponse> {
  const message: Record<string, unknown> = {
    type: "homematicip_local/loom/editor/request",
    entry_id: entryId,
    method: req.method,
    path: req.path,
    query: req.query,
    headers: req.headers,
  };
  // A GET carries no body; sending `body: undefined` would serialise as a
  // missing key anyway, but an explicit `null` would reach the daemon as one.
  if (req.body !== undefined) message.body = req.body;
  try {
    return await hass.callWS<LoomEditorResponse>(message);
  } catch (err) {
    throw asError(err);
  }
}

/**
 * Subscribes to the daemon's event stream of an entry: one event per daemon
 * frame. Rejects with the relay's error when the stream cannot be opened.
 */
export async function subscribeLoomEditorStream(
  hass: HomeAssistant,
  entryId: string,
  onFrame: (raw: unknown) => void,
): Promise<() => Promise<void>> {
  if (!hass.connection) throw new Error("Home Assistant offers no WebSocket connection");
  return hass.connection.subscribeMessage<unknown>(onFrame, {
    type: "homematicip_local/loom/editor/subscribe",
    entry_id: entryId,
  });
}

/**
 * The event stream as the component's `subscribe` asks for it: synchronous,
 * returning its closer before the subscription is confirmed. A stream that
 * cannot be opened leaves the editor without live updates, which is the
 * component's documented fallback, so the failure is logged and not thrown.
 */
function subscribeForEditor(
  hass: HomeAssistant,
  entryId: string,
  onFrame: (raw: unknown) => void,
): () => void {
  const connection = hass.connection;
  if (!connection) return () => {};
  let closed = false;
  let unsubscribe: (() => Promise<void>) | null = null;
  // After a reconnect home-assistant-js-websocket subscribes again on its own
  // and then fires "ready" (connection.js `_setSocket`); the frames of the gap
  // are gone, so the editor is told to reload.
  const onReady = () => onFrame({ ...REPLAY_LOST });
  subscribeLoomEditorStream(hass, entryId, onFrame).then(
    (unsub) => {
      if (closed) {
        void unsub().catch(() => {});
        return;
      }
      unsubscribe = unsub;
      connection.addEventListener("ready", onReady);
    },
    (err: unknown) => {
      console.warn("loom-device-editor: no live updates from the daemon", err);
    },
  );
  return () => {
    closed = true;
    connection.removeEventListener("ready", onReady);
    const unsub = unsubscribe;
    unsubscribe = null;
    if (unsub) void unsub().catch(() => {});
  };
}

/**
 * A transport bound to one config entry. `hass` is read on every call: Home
 * Assistant replaces the object on each state change, and the component keeps
 * the transport for its whole life.
 */
export function createLoomEditorTransport(
  hass: () => HomeAssistant,
  entryId: string,
): LoomEditorTransport {
  return {
    request: (req) => loomEditorRequest(hass(), entryId, req),
    subscribe: (onFrame) => subscribeForEditor(hass(), entryId, onFrame),
  };
}
