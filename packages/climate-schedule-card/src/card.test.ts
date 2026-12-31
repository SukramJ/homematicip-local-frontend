import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createHass,
  hassEntity,
  mount,
  optionsOf,
  pickFile,
  query,
  queryOrThrow,
  settle,
  statesOf,
  textOf,
  update,
} from "@hmip/test-utils";
import { parseSimpleWeekdaySchedule, WEEKDAYS } from "@hmip/schedule-core";
import type { SaveScheduleDetail } from "@hmip/schedule-ui";

import { HomematicScheduleCard } from "./card";

const CARD = "homematicip-local-climate-schedule-card";

const scheduleData = Object.fromEntries(
  WEEKDAYS.map((weekday) => [
    weekday,
    {
      base_temperature: 17,
      periods: [{ starttime: "06:00", endtime: "09:00", temperature: 21.5 }],
    },
  ]),
);

const thermostat = (entityId: string, attributes: Record<string, unknown> = {}) =>
  hassEntity(entityId, "heat", {
    friendly_name: "Living Room",
    active_profile: "P1",
    available_profiles: ["P1", "P2"],
    schedule_data: scheduleData,
    ...attributes,
  });

/** Mount the card with a config applied, the way Lovelace does. */
async function mountCard(
  config: Record<string, unknown>,
  states: Record<string, ReturnType<typeof hassEntity>> = statesOf(thermostat("climate.living")),
): Promise<HomematicScheduleCard> {
  const card = await mount<HomematicScheduleCard>(CARD);
  card.setConfig(config as never);
  await update(card, { hass: createHass({ states }) as never });
  return card;
}

describe("climate schedule card", () => {
  it("registers itself under the Lovelace card type", () => {
    expect(customElements.get(CARD)).toBeDefined();
  });

  it("announces itself to the card picker", () => {
    expect(window.customCards?.some((card) => card.type === CARD)).toBe(true);
  });

  describe("getStubConfig", () => {
    it("preselects a climate entity that carries schedule data", () => {
      const hass = createHass({
        states: statesOf(
          hassEntity("climate.without_schedule", "heat"),
          thermostat("climate.living"),
        ),
      });

      expect(HomematicScheduleCard.getStubConfig(hass as never)).toEqual({
        type: `custom:${CARD}`,
        entities: ["climate.living"],
      });
    });

    it("yields an empty card when nothing schedulable exists", () => {
      const hass = createHass({ states: statesOf(hassEntity("light.kitchen")) });

      expect(HomematicScheduleCard.getStubConfig(hass as never)).toEqual({
        type: `custom:${CARD}`,
        entities: [],
      });
    });
  });

  it("renders nothing before Lovelace supplies a config", async () => {
    const card = await mount<HomematicScheduleCard>(CARD);

    expect(textOf(card)).toBe("");
  });

  it("renders the schedule grid for a thermostat", async () => {
    const card = await mountCard({ entity: "climate.living" });

    expect(query(card, "hmip-schedule-grid")).not.toBeNull();
  });

  it("names the card after the entity", async () => {
    const card = await mountCard({ entity: "climate.living" });

    expect(textOf(card)).toContain("Living Room");
  });

  it("prefers an explicitly configured name", async () => {
    const card = await mountCard({ entity: "climate.living", name: "Upstairs" });

    expect(textOf(card)).toContain("Upstairs");
  });

  it("reports an entity that is not in the state machine", async () => {
    const card = await mountCard({ entity: "climate.missing" }, {});

    expect(textOf(card)).toContain("Entity climate.missing not found");
  });

  it("reports a thermostat that exposes no schedule", async () => {
    const card = await mountCard(
      { entity: "climate.living" },
      statesOf(thermostat("climate.living", { schedule_data: undefined })),
    );

    expect(textOf(card)).toContain("does not provide schedule data");
  });

  it("rejects a sensor whose schedule is not a climate schedule", async () => {
    const card = await mountCard(
      { entity: "sensor.switch_schedule" },
      statesOf(
        hassEntity("sensor.switch_schedule", "on", {
          schedule_type: "switch",
          schedule_data: scheduleData,
        }),
      ),
    );

    expect(textOf(card)).toContain("does not have a climate schedule type");
  });

  it("translates the error into the Home Assistant language", async () => {
    const card = await mount<HomematicScheduleCard>(CARD);
    card.setConfig({ entity: "climate.missing" } as never);
    await update(card, { hass: createHass({ language: "de", states: {} }) as never });

    expect(textOf(card)).toContain("nicht gefunden");
  });

  it("lets the card config override the Home Assistant language", async () => {
    const card = await mount<HomematicScheduleCard>(CARD);
    card.setConfig({ entity: "climate.missing", language: "de" } as never);
    await update(card, { hass: createHass({ language: "en", states: {} }) as never });

    expect(textOf(card)).toContain("nicht gefunden");
  });

  describe("setConfig", () => {
    it("accepts the single-entity form", async () => {
      const card = await mountCard({ entity: "climate.living" });

      expect(textOf(card)).toContain("Living Room");
    });

    it("accepts the list form with plain entity ids", async () => {
      const card = await mountCard({ entities: ["climate.living"] });

      expect(textOf(card)).toContain("Living Room");
    });

    it("accepts the list form with entity objects", async () => {
      const card = await mountCard({ entities: [{ entity: "climate.living" }] });

      expect(textOf(card)).toContain("Living Room");
    });

    it("trims surrounding whitespace", async () => {
      const card = await mountCard({ entity: "  climate.living  " });

      expect(textOf(card)).toContain("Living Room");
    });

    it("shows an entity selector once more than one entity is configured", async () => {
      const card = await mountCard(
        { entities: ["climate.living", "climate.bedroom"] },
        statesOf(
          thermostat("climate.living"),
          thermostat("climate.bedroom", { friendly_name: "Bedroom" }),
        ),
      );

      expect(
        optionsOf(queryOrThrow(card, "ha-select.entity-selector")).map((option) => option.value),
      ).toEqual(["climate.bedroom", "climate.living"]);
    });

    it("keeps no entity selector for a single entity", async () => {
      const card = await mountCard({ entity: "climate.living" });

      expect(query(card, "ha-select.entity-selector")).toBeNull();
    });

    it("ignores an empty entity id", async () => {
      const card = await mountCard({ entity: "", entities: ["climate.living"] });

      expect(textOf(card)).toContain("Living Room");
    });
  });

  describe("saving a schedule", () => {
    const SET_WEEKDAY = "homematicip_local/config/set_climate_schedule_weekday";

    /** A thermostat the save path can resolve a device and config entry for. */
    const addressable = () =>
      statesOf(
        thermostat("climate.living", {
          address: "VCU0000001:1",
          config_entry_id: "entry-1",
        }),
      );

    /** What the editor reports for a weekday once it was edited. */
    const day = (weekday: string, temperature: number): SaveScheduleDetail["days"][number] => ({
      weekday: weekday as never,
      blocks: parseSimpleWeekdaySchedule({
        base_temperature: 17,
        periods: [{ starttime: "06:00", endtime: "09:00", temperature }],
      }).blocks,
      baseTemperature: 17,
    });

    const save = async (card: HomematicScheduleCard, days: SaveScheduleDetail["days"]) => {
      queryOrThrow(card, "hmip-schedule-editor").dispatchEvent(
        new CustomEvent<SaveScheduleDetail>("save-schedule", {
          detail: { days },
          bubbles: true,
          composed: true,
        }),
      );
      await settle(card);
    };

    it("writes one call per changed weekday", async () => {
      const hass = createHass({ states: addressable(), ws: { [SET_WEEKDAY]: { success: true } } });
      const card = await mount<HomematicScheduleCard>(CARD);
      card.setConfig({ entity: "climate.living" } as never);
      await update(card, { hass: hass as never });

      await save(card, [day("MONDAY", 23), day("WEDNESDAY", 19)]);

      expect(hass.sentOf(SET_WEEKDAY).map((message) => message.weekday)).toEqual([
        "MONDAY",
        "WEDNESDAY",
      ]);
      expect(
        hass
          .sentOf(SET_WEEKDAY)
          .map((message) => (message.simple_weekday_list as { temperature: number }[])[0]),
      ).toEqual([
        { starttime: "06:00", endtime: "09:00", temperature: 23 },
        { starttime: "06:00", endtime: "09:00", temperature: 19 },
      ]);
    });

    it("names a missing right", async () => {
      const hass = createHass({ states: addressable() });
      hass.failWith(SET_WEEKDAY, { code: "unauthorized", message: "Insufficient permissions" });
      const card = await mount<HomematicScheduleCard>(CARD);
      card.setConfig({ entity: "climate.living" } as never);
      await update(card, { hass: hass as never });

      await save(card, [day("MONDAY", 23)]);

      expect(textOf(card)).toContain("You don't have permission to perform this action.");
    });

    it("stops at the first weekday the backend rejects", async () => {
      const hass = createHass({ states: addressable() });
      hass.failWith(SET_WEEKDAY, new Error("boom"));
      const card = await mount<HomematicScheduleCard>(CARD);
      card.setConfig({ entity: "climate.living" } as never);
      await update(card, { hass: hass as never });

      await save(card, [day("MONDAY", 23), day("WEDNESDAY", 19)]);

      expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(1);
    });
  });

  describe("the profile a card shows and writes", () => {
    const SET_WEEKDAY = "homematicip_local/config/set_climate_schedule_weekday";
    const SET_PROFILE = "homematicip_local/config/set_climate_active_profile";

    const profileData = (temperature: number) =>
      Object.fromEntries(
        WEEKDAYS.map((weekday) => [
          weekday,
          {
            base_temperature: 17,
            periods: [{ starttime: "06:00", endtime: "09:00", temperature }],
          },
        ]),
      );

    /** The device runs `device`, the attributes carry the data of `shown`. */
    const states = (shown: "P1" | "P2", device = 1) =>
      statesOf(
        thermostat("climate.living", {
          address: "VCU0000001:1",
          config_entry_id: "entry-1",
          active_profile: undefined,
          current_schedule_profile: shown,
          device_active_profile_index: device,
          schedule_data: profileData(shown === "P1" ? 21 : 25),
        }),
      );

    const cardOn = async (
      hass: ReturnType<typeof createHass>,
      config: Record<string, unknown> = {},
    ) => {
      const card = await mount<HomematicScheduleCard>(CARD);
      card.setConfig({ entity: "climate.living", ...config } as never);
      await update(card, { hass: hass as never });
      return card;
    };

    const openEditor = async (card: HomematicScheduleCard) => {
      queryOrThrow(card, "hmip-schedule-grid").dispatchEvent(
        new CustomEvent("weekday-click", { detail: { weekday: "MONDAY" } }),
      );
      await settle(card);
      return queryOrThrow<HTMLElement & { scheduleData: unknown; open: boolean }>(
        card,
        "hmip-schedule-editor",
      );
    };

    const days = (...weekdays: string[]) => ({
      days: weekdays.map((weekday) => ({
        weekday,
        blocks: parseSimpleWeekdaySchedule({
          base_temperature: 17,
          periods: [{ starttime: "06:00", endtime: "09:00", temperature: 23 }],
        }).blocks,
        baseTemperature: 17,
      })),
    });

    /** Answers the weekday writes; the first one arrives together with `next`. */
    const switchDuringFirstWrite = (
      hass: ReturnType<typeof createHass>,
      card: () => HomematicScheduleCard,
      next: ReturnType<typeof states>,
    ) => {
      let first = true;
      hass.respond(SET_WEEKDAY, () => {
        if (first) {
          first = false;
          card().hass = { ...hass, states: next } as never;
          return card().updateComplete.then(() => ({ success: true }));
        }
        return { success: true };
      });
    };

    it("is the one the schedule data belongs to, not the device's", async () => {
      const hass = createHass({ states: states("P2"), ws: { [SET_WEEKDAY]: { success: true } } });
      const card = await cardOn(hass);

      expect(
        queryOrThrow<HTMLElement & { value: string }>(card, "ha-select.profile-selector").value,
      ).toBe("P2");
      const editor = await openEditor(card);
      editor.dispatchEvent(new CustomEvent("save-schedule", { detail: days("MONDAY") }));
      await settle(card);

      expect(hass.lastSent(SET_WEEKDAY).profile).toBe("P2");
    });

    it("asks once for the configured profile and shows it when it arrives", async () => {
      const hass = createHass({ states: states("P1"), ws: { [SET_PROFILE]: { success: true } } });
      const card = await cardOn(hass, { profile: "P2" });
      const selector = () =>
        queryOrThrow<HTMLElement & { value: string }>(card, "ha-select.profile-selector");

      expect(selector().value).toBe("P1");
      expect(hass.lastSent(SET_PROFILE).profile).toBe("P2");

      await update(card, { hass: { ...hass, states: states("P1") } as never });
      expect(hass.sentOf(SET_PROFILE)).toHaveLength(1);

      await update(card, { hass: { ...hass, states: states("P2") } as never });
      expect(selector().value).toBe("P2");
    });

    it("cannot be edited while the entity does not name it", async () => {
      const unnamed = states("P1");
      unnamed["climate.living"].attributes.current_schedule_profile = undefined;
      const card = await cardOn(createHass({ states: unnamed }));

      expect(
        queryOrThrow<HTMLElement & { editable: boolean }>(card, "hmip-schedule-grid").editable,
      ).toBe(false);
    });

    it("stays the same for every day of a save", async () => {
      const hass = createHass({ states: states("P1") });
      const card = await cardOn(hass);
      switchDuringFirstWrite(hass, () => card, states("P2", 2));
      const editor = await openEditor(card);

      editor.dispatchEvent(new CustomEvent("save-schedule", { detail: days("MONDAY", "FRIDAY") }));
      await vi.waitFor(() => expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(2));

      expect(hass.sentOf(SET_WEEKDAY).map((message) => message.profile)).toEqual(["P1", "P1"]);
    });

    it("stays with an open editor while the card moves on", async () => {
      const hass = createHass({ states: states("P1"), ws: { [SET_WEEKDAY]: { success: true } } });
      const card = await cardOn(hass);
      const editor = await openEditor(card);

      await update(card, { hass: { ...hass, states: states("P2") } as never });
      expect(editor.scheduleData).toEqual(profileData(21));

      editor.dispatchEvent(new CustomEvent("save-schedule", { detail: days("MONDAY") }));
      await settle(card);
      expect(hass.lastSent(SET_WEEKDAY).profile).toBe("P1");
    });

    it("stays the same for every day of an import", async () => {
      const hass = createHass({ states: states("P1") });
      const card = await cardOn(hass);
      switchDuringFirstWrite(hass, () => card, states("P2", 2));
      vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
      );

      await importFile(card, JSON.stringify(profileData(23)));
      await vi.waitFor(() => expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(7));

      expect(new Set(hass.sentOf(SET_WEEKDAY).map((message) => message.profile))).toEqual(
        new Set(["P1"]),
      );
    });

    it("asks with the device and the profile before an import writes", async () => {
      const hass = createHass({ states: states("P1"), ws: { [SET_WEEKDAY]: { success: true } } });
      const card = await cardOn(hass);
      const ask = vi.fn((_text: string) => false);
      vi.stubGlobal("confirm", ask);

      await importFile(card, JSON.stringify(profileData(23)));

      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[0][0]).toContain("P1");
      expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(0);
    });

    it("refuses an import file that is too large", async () => {
      const hass = createHass({ states: states("P1") });
      const card = await cardOn(hass);

      await importFile(card, " ".repeat(1024 * 1024 + 1));

      expect(textOf(card)).toContain("The file is too large");
      expect(hass.sentOf(SET_WEEKDAY)).toHaveLength(0);
    });

    afterEach(() => vi.unstubAllGlobals());

    /** Press the import button and pick a file with `content`. */
    async function importFile(card: HomematicScheduleCard, content: string): Promise<void> {
      await pickFile(
        () =>
          query(card, 'ha-icon-button[data-action="import"]')!.dispatchEvent(new Event("click")),
        content,
      );
      await settle(card);
    }
  });
});
