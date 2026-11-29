/**
 * Where a `loom-navigate` event of `<loom-device-editor>` leads in this panel.
 *
 * The component does not follow its own links; it reports the daemon UI's
 * hash route and leaves the decision to the host (openccu-loom ADR 0089). The
 * grammar is the daemon SPA's router (`assets/ui/src/App.svelte`):
 * `#/devices`, `#/devices/<address>[/channels/<n>][?tab=<sub>]`, and the
 * link pages `#/links/<sender>/<receiver>` and `#/links/new?…`
 * (`assets/ui/src/lib/links/link-routes.ts`).
 *
 * The link pages resolve to the device they start from as well: the sender's
 * device for a link profile, the anchored device for the wizard. The panel
 * shows the page through the element's `link` / `linkWizard` properties, and
 * the device is where it lands when the element predates them.
 */

export type LoomTarget =
  | { kind: "device-list" }
  | { kind: "device"; address: string; channel?: number; sub?: string }
  | { kind: "link-profile"; address: string; sender: string; receiver: string }
  | {
      kind: "link-wizard";
      address: string;
      /** The wizard's query as the daemon UI wrote it (`device=…`, `sender=…`, `receiver=…`). */
      query: string;
    }
  | { kind: "unsupported"; route: string };

/** Device address of a channel address (`ADDR:3` → `ADDR`). */
function deviceOf(channelAddress: string): string {
  const i = channelAddress.lastIndexOf(":");
  return i < 0 ? channelAddress : channelAddress.slice(0, i);
}

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function resolveLoomRoute(route: string): LoomTarget {
  const unsupported: LoomTarget = { kind: "unsupported", route };
  const raw = route.startsWith("#") ? route.slice(1) : route;
  const q = raw.indexOf("?");
  const path = q < 0 ? raw : raw.slice(0, q);
  const query = q < 0 ? "" : raw.slice(q + 1);
  const params = new URLSearchParams(query);

  if (/^\/devices\/?$/.test(path)) return { kind: "device-list" };

  const device = /^\/devices\/([^/]+)(?:\/channels\/(\d+))?\/?$/.exec(path);
  if (device) {
    const address = decode(device[1]);
    if (!address) return unsupported;
    const target: LoomTarget = { kind: "device", address };
    if (device[2] !== undefined) target.channel = Number(device[2]);
    const sub = params.get("tab");
    if (sub) target.sub = sub;
    return target;
  }

  if (/^\/links\/new\/?$/.test(path)) {
    const anchor = params.get("device") ?? params.get("sender") ?? params.get("receiver");
    if (!anchor) return unsupported;
    return { kind: "link-wizard", address: deviceOf(anchor), query };
  }

  const link = /^\/links\/([^/]+)\/([^/]+)\/?$/.exec(path);
  if (link) {
    const sender = decode(link[1]);
    const receiver = decode(link[2]);
    if (!sender || !receiver) return unsupported;
    return { kind: "link-profile", address: deviceOf(sender), sender, receiver };
  }

  return unsupported;
}
