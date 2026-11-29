import { describe, expect, it } from "vitest";

import { resolveLoomRoute } from "./loom-routes";

describe("resolveLoomRoute", () => {
  it.each([
    ["#/devices", { kind: "device-list" }],
    ["#/devices/", { kind: "device-list" }],
    ["#/devices/000ABCDE", { kind: "device", address: "000ABCDE" }],
    ["#/devices/000ABCDE/channels/3", { kind: "device", address: "000ABCDE", channel: 3 }],
    ["#/devices/000ABCDE?tab=links", { kind: "device", address: "000ABCDE", sub: "links" }],
    [
      "#/devices/000ABCDE/channels/0?tab=schedule",
      { kind: "device", address: "000ABCDE", channel: 0, sub: "schedule" },
    ],
    // Addresses are URI-encoded by the daemon UI (`encodeURIComponent`).
    ["#/devices/CUX%2F01", { kind: "device", address: "CUX/01" }],
  ])("maps the device route %s", (route, expected) => {
    expect(resolveLoomRoute(route)).toEqual(expected);
  });

  it("names both channels of a link profile page and the sender's device", () => {
    expect(resolveLoomRoute("#/links/DEVA%3A1/PEERA%3A3")).toEqual({
      kind: "link-profile",
      address: "DEVA",
      sender: "DEVA:1",
      receiver: "PEERA:3",
    });
  });

  it.each([
    ["#/links/new?device=DEVB", "DEVB", "device=DEVB"],
    ["#/links/new?sender=DEVA%3A1", "DEVA", "sender=DEVA%3A1"],
    ["#/links/new?receiver=DEVC%3A2", "DEVC", "receiver=DEVC%3A2"],
  ])("keeps the wizard's query and its anchored device for %s", (route, address, query) => {
    expect(resolveLoomRoute(route)).toEqual({ kind: "link-wizard", address, query });
  });

  it.each([
    "#/links/new",
    "#/links",
    "#/links/DEVA%3A1/%E0%A4%A",
    "#/schedules/x",
    "#/settings",
    "",
    "#/devices/%E0%A4%A",
  ])("reports %s as unsupported", (route) => {
    expect(resolveLoomRoute(route)).toEqual({ kind: "unsupported", route });
  });
});
