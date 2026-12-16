import { describe, expect, it } from "vitest";

import {
  createHass,
  featureCatalog,
  featureOverview,
  mount,
  query,
  queryAll,
  queryOrThrow,
  setChecked,
  textOf,
} from "@hmip/test-utils";
import type { FeatureOverview } from "@hmip/panel-api";

import "./feature-overview";
import { comparisonColumns, groupFeatures } from "./feature-overview";
import type { HmFeatureOverview } from "./feature-overview";

const TYPE = "homematicip_local/integration/get_feature_overview";

async function mountOverview(
  overview: FeatureOverview = featureOverview(),
  language = "en",
): Promise<HmFeatureOverview> {
  const hass = createHass({ language, ws: { [TYPE]: overview } });
  return mount<HmFeatureOverview>("hm-feature-overview", { hass, entryId: "entry-1" });
}

const headerColumns = (el: HmFeatureOverview): (string | undefined)[] =>
  queryAll<HTMLElement>(el, "thead th.cmp").map((th) => th.dataset.column);

const row = (el: HmFeatureOverview, key: string): HTMLElement =>
  queryOrThrow<HTMLElement>(el, `tr[data-key="${key}"]`);

describe("comparisonColumns", () => {
  it("lists the own variant's paths, or every column in catalog order", () => {
    const catalog = featureCatalog();
    expect(comparisonColumns(catalog, "openccu", false)).toEqual([
      "openccu/direct",
      "openccu/loom",
    ]);
    expect(comparisonColumns(catalog, "ccu_jack", true)).toEqual([
      "openccu/direct",
      "openccu/loom",
      "ccu_jack/direct",
    ]);
  });

  it("has no own columns for a variant the catalog does not know", () => {
    expect(comparisonColumns(featureCatalog(), "unknown", false)).toEqual([]);
  });
});

describe("groupFeatures", () => {
  it("keeps catalog group order and puts unknown keys under 'other'", () => {
    const overview = featureOverview();
    overview.features.push({
      key: "loom.future",
      available: true,
      reason: null,
      delivery: "push",
      unlock: [],
    });
    expect(groupFeatures(overview).map(([group, rows]) => [group, rows.length])).toEqual([
      ["hub", 2],
      ["device", 1],
      ["other", 1],
    ]);
  });
});

describe("hm-feature-overview", () => {
  it("asks for the entry's overview", async () => {
    const hass = createHass({ ws: { [TYPE]: featureOverview() } });
    await mount<HmFeatureOverview>("hm-feature-overview", { hass, entryId: "entry-1" });
    expect(hass.lastSent(TYPE)).toEqual({ type: TYPE, entry_id: "entry-1" });
  });

  it("names the system and path from the catalog", async () => {
    const el = await mountOverview();
    const text = textOf(el);
    expect(text).toContain("OpenCCU");
    expect(text).toContain("Direct (aiohomematic)");
    expect(text).toContain("3.89.14");
  });

  it("compares with the own variant and highlights the own column", async () => {
    const el = await mountOverview();
    expect(headerColumns(el)).toEqual(["openccu/direct", "openccu/loom"]);
    const own = queryAll<HTMLElement>(el, "thead th.cmp.own");
    expect(own.map((th) => th.dataset.column)).toEqual(["openccu/direct"]);
  });

  it("adds every catalog column with the compare toggle", async () => {
    const el = await mountOverview();
    setChecked(queryOrThrow(el, ".compare-toggle ha-switch"), true);
    await el.updateComplete;
    expect(headerColumns(el)).toEqual(["openccu/direct", "openccu/loom", "ccu_jack/direct"]);
  });

  it("shows delivery with the poll interval for an available feature", async () => {
    const el = await mountOverview();
    expect(textOf(row(el, "hub.sysvars"))).toContain("Poll");
    expect(textOf(row(el, "hub.sysvars"))).toContain("every 30 s");
    expect(textOf(row(el, "device.values.push"))).toContain("Push");
    expect(textOf(row(el, "device.values.push"))).not.toContain("every");
  });

  it("shows the reason and readable unlock hints for an unavailable feature", async () => {
    const el = await mountOverview();
    const text = textOf(row(el, "hub.sysvars.push"));
    expect(text).toContain("Not enabled");
    expect(text).toContain("Experimental features: SYSVAR_VALUE_CHANGE");
    expect(text).toContain("Also available: Via openccu-loom");
  });

  it("joins variant hints into one line and falls back to the raw value", async () => {
    const overview = featureOverview({
      features: [
        {
          key: "hub.sysvars",
          available: false,
          reason: "not_supported_by_system",
          delivery: "poll",
          unlock: [
            { kind: "variant", value: "openccu" },
            { kind: "variant", value: "ccu_jack" },
            { kind: "config", value: "some_daemon_option" },
          ],
        },
      ],
    });
    const el = await mountOverview(overview);
    const text = textOf(row(el, "hub.sysvars"));
    expect(text).toContain("Offered by: OpenCCU, CCU-Jack");
    expect(text).toContain("some_daemon_option");
  });

  it("marks catalog cells and explains a conditional one", async () => {
    const el = await mountOverview();
    const cells = queryAll<HTMLElement>(row(el, "hub.sysvars.push"), "td.cmp .cell");
    expect(cells.map((c) => c.className)).toEqual(["cell conditional", "cell supported"]);
    expect(cells[0].title).toContain("OpenCCU nightly");
  });

  it("renders German texts from the catalog and the translations", async () => {
    const el = await mountOverview(featureOverview(), "de");
    const text = textOf(el);
    expect(text).toContain("Gepushte Systemvariablen-Werte");
    expect(text).toContain("Nicht aktiviert");
    expect(text).toContain("Geräte");
  });

  it("labels an unknown variant and shows no own columns", async () => {
    const el = await mountOverview(featureOverview({ variant: "unknown" }));
    expect(textOf(el)).toContain("Unknown");
    expect(headerColumns(el)).toEqual([]);
  });

  it("shows the error when the command fails", async () => {
    const hass = createHass();
    hass.failWith(TYPE, new Error("central not connected"));
    const el = await mount<HmFeatureOverview>("hm-feature-overview", { hass, entryId: "entry-1" });
    expect(textOf(queryOrThrow(el, ".error"))).toContain("central not connected");
    expect(query(el, "table")).toBeNull();
  });
});
