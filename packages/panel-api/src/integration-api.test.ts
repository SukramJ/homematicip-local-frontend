import { describe, expect, it } from "vitest";

import { createHass, featureOverview } from "@hmip/test-utils";

import { getFeatureOverview } from "./integration-api";

describe("getFeatureOverview", () => {
  const TYPE = "homematicip_local/integration/get_feature_overview";

  it("sends the entry id and returns the overview as sent", async () => {
    const overview = featureOverview();
    const hass = createHass({ ws: { [TYPE]: overview } });

    expect(await getFeatureOverview(hass, "entry-1")).toEqual(overview);
    expect(hass.lastSent(TYPE)).toEqual({ type: TYPE, entry_id: "entry-1" });
  });

  it("propagates a backend failure", async () => {
    const hass = createHass();
    hass.failWith(TYPE, new Error("Config entry not found"));

    await expect(getFeatureOverview(hass, "entry-1")).rejects.toThrow("Config entry not found");
  });
});
