import { describe, expect, it } from "vitest";

import {
  click,
  createHass,
  eventSpy,
  featureOverview,
  mount,
  query,
  queryOrThrow,
  textOf,
} from "@hmip/test-utils";
import type { FakeHass } from "@hmip/test-utils";

import "./integration-dashboard";
import type { HmIntegrationDashboard } from "./integration-dashboard";

const FEATURES = "homematicip_local/integration/get_feature_overview";

function dashboardHass(): FakeHass {
  return createHass({
    ws: {
      "homematicip_local/integration/get_device_statistics": {
        total_devices: 0,
        unreachable_devices: 0,
        firmware_updatable_devices: 0,
        by_interface: {},
      },
      "homematicip_local/integration/get_system_health": {
        central_state: "RUNNING",
        overall_health_score: 1,
      },
      "homematicip_local/integration/get_command_throttle_stats": { throttle_stats: {} },
      "homematicip_local/integration/get_incidents": {
        incidents: [],
        summary: { total_incidents: 0, incidents_by_type: {}, incidents_by_severity: {} },
      },
      "config/entity_registry/list": [],
      [FEATURES]: featureOverview(),
    },
  });
}

async function mountDashboard(hass: FakeHass): Promise<HmIntegrationDashboard> {
  const el = await mount<HmIntegrationDashboard>("hm-integration-dashboard", {
    hass,
    entryId: "entry-1",
  });
  // the overview loads beside the polled data; let both settle
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
  return el;
}

describe("hm-integration-dashboard feature card", () => {
  it("summarises the backend's features", async () => {
    const el = await mountDashboard(dashboardHass());
    const card = queryOrThrow(el, ".features-card");
    const text = textOf(card);
    expect(text).toContain("OpenCCU");
    expect(text).toContain("Direct (aiohomematic)");
    // two of three available: one pushed, one polled
    expect(textOf(queryOrThrow(card, ".available-count"))).toBe("2 of 3");
    expect(textOf(queryOrThrow(card, ".delivery-count"))).toBe("1 / 1");
  });

  it("asks the panel to open the overview", async () => {
    const el = await mountDashboard(dashboardHass());
    const events = eventSpy(el, "show-feature-overview");
    await click(queryOrThrow(el, ".features-card ha-button"), el);
    expect(events).toHaveLength(1);
  });

  it("hides the card when the overview cannot be loaded, keeping the rest", async () => {
    const hass = dashboardHass();
    hass.failWith(FEATURES, new Error("unknown command"));
    const el = await mountDashboard(hass);
    expect(query(el, ".features-card")).toBeNull();
    expect(textOf(el)).toContain("RUNNING");
  });
});
