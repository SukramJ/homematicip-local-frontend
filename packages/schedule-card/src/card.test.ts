import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createHass,
  hassEntity,
  mount,
  pickFile,
  query,
  queryOrThrow,
  settle,
  statesOf,
  textOf,
  update,
} from "@hmip/test-utils";

import { HomematicScheduleCard } from "./card";

const CARD = "homematicip-local-schedule-card";

/** One "switch on at 06:30 on weekdays" event, in the backend's wire shape. */
const scheduleEntries = {
  "1": {
    weekdays: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
    time: "06:30",
    condition: "fixed_time",
    astro_type: null,
    astro_offset_minutes: 0,
    target_channels: ["VCU0000001:4"],
    level: 1,
    level_2: null,
    duration: null,
    ramp_time: null,
    lock_mode: null,
    lock_action: null,
    permission: null,
  },
};

/** A switch entity carrying the schedule attributes the card requires. */
const scheduleEntity = (entityId: string, attributes: Record<string, unknown> = {}) =>
  hassEntity(entityId, "on", {
    friendly_name: "Garden Pump",
    schedule_type: "default",
    schedule_domain: "switch",
    schedule_channel_address: "VCU0000001:4",
    schedule_data: { entries: scheduleEntries },
    ...attributes,
  });

async function mountCard(
  config: Record<string, unknown>,
  states: Record<string, ReturnType<typeof hassEntity>> = statesOf(
    scheduleEntity("switch.garden_pump"),
  ),
): Promise<HomematicScheduleCard> {
  const card = await mount<HomematicScheduleCard>(CARD);
  card.setConfig(config as never);
  await update(card, { hass: createHass({ states }) as never });
  return card;
}

describe("schedule card", () => {
  it("registers itself under the Lovelace card type", () => {
    expect(customElements.get(CARD)).toBeDefined();
  });

  it("announces itself to the card picker", () => {
    expect(window.customCards?.some((card) => card.type === CARD)).toBe(true);
  });

  it("offers an editable stub config to the card picker", () => {
    expect(HomematicScheduleCard.getStubConfig()).toEqual({
      entity: "",
      editable: true,
      hour_format: "24",
    });
  });

  it("points the visual editor at its own editor element", () => {
    expect(HomematicScheduleCard.getConfigElement().localName).toBe(`${CARD}-editor`);
  });

  it("renders nothing before Lovelace supplies a config", async () => {
    const card = await mount<HomematicScheduleCard>(CARD);

    expect(textOf(card)).toBe("");
  });

  it("renders the schedule list for a compatible entity", async () => {
    const card = await mountCard({ entity: "switch.garden_pump" });

    expect(query(card, "hmip-device-schedule-list")).not.toBeNull();
  });

  it("waits with a loading state until the entity carries schedule entries", async () => {
    const card = await mountCard(
      { entity: "switch.garden_pump" },
      statesOf(scheduleEntity("switch.garden_pump", { schedule_data: undefined })),
    );

    expect(query(card, "hmip-device-schedule-list")).toBeNull();
    expect(textOf(card)).toContain("Loading");
  });

  it("names the card after the entity", async () => {
    const card = await mountCard({ entity: "switch.garden_pump" });

    expect(textOf(card)).toContain("Garden Pump");
  });

  it("prefers an explicitly configured name", async () => {
    const card = await mountCard({ entity: "switch.garden_pump", name: "Irrigation" });

    expect(textOf(card)).toContain("Irrigation");
  });

  it("reports an entity that is not in the state machine", async () => {
    const card = await mountCard({ entity: "switch.missing" }, {});

    expect(textOf(card)).toContain("Entity switch.missing not found");
  });

  it("rejects an entity whose schedule type is not 'default'", async () => {
    const card = await mountCard(
      { entity: "climate.living" },
      statesOf(scheduleEntity("climate.living", { schedule_type: "climate" })),
    );

    expect(textOf(card)).toContain("not a compatible schedule entity");
  });

  it("translates into the Home Assistant language", async () => {
    const card = await mount<HomematicScheduleCard>(CARD);
    card.setConfig({ entity: "switch.missing" } as never);
    await update(card, { hass: createHass({ language: "de", states: {} }) as never });

    expect(textOf(card)).toContain("nicht gefunden");
  });

  describe("setConfig", () => {
    it("accepts the single-entity form", async () => {
      const card = await mountCard({ entity: "switch.garden_pump" });

      expect(textOf(card)).toContain("Garden Pump");
    });

    it("accepts the list form with plain entity ids", async () => {
      const card = await mountCard({ entities: ["switch.garden_pump"] });

      expect(textOf(card)).toContain("Garden Pump");
    });

    it("trims surrounding whitespace", async () => {
      const card = await mountCard({ entity: "  switch.garden_pump  " });

      expect(textOf(card)).toContain("Garden Pump");
    });
  });

  describe("importing a schedule", () => {
    const SET_SCHEDULE = "homematicip_local/config/set_device_schedule";
    const entry = scheduleEntries["1"];
    const lockEntry = (overrides: Record<string, unknown>) => ({
      ...entry,
      weekdays: ["MONDAY", "SUNDAY"],
      time: "02:00",
      lock_mode: "door_lock",
      lock_action: "unlock_autorelock_end",
      ...overrides,
    });

    afterEach(() => vi.unstubAllGlobals());

    interface ImportOptions {
      domain?: string;
      language?: string;
      failure?: { code: string; message: string };
    }

    /** Import `content` and answer the question with `answer`. */
    async function importInto(content: unknown, answer: boolean, options: ImportOptions = {}) {
      const ask = vi.fn((_text: string) => answer);
      vi.stubGlobal("confirm", ask);
      const hass = createHass({
        language: options.language,
        states: statesOf(
          scheduleEntity("switch.garden_pump", {
            schedule_domain: options.domain ?? "switch",
            address: "VCU0000001:4",
            config_entry_id: "entry-1",
          }),
        ),
        ws: { [SET_SCHEDULE]: { success: true } },
      });
      if (options.failure) hass.failWith(SET_SCHEDULE, options.failure);
      const card = await mount<HomematicScheduleCard>(CARD);
      card.setConfig({ entity: "switch.garden_pump", show_import_export: true } as never);
      await update(card, { hass: hass as never });
      await pickFile(
        () => queryOrThrow(card, '[data-action="import"]').dispatchEvent(new Event("click")),
        typeof content === "string" ? content : JSON.stringify(content),
      );
      await settle(card);
      return { card, hass, ask };
    }

    it("asks with the device and the number of entries before it writes", async () => {
      const { hass, ask } = await importInto({ schedule: { "1": entry, "2": entry } }, false);

      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[0][0]).toContain("Garden Pump");
      expect(ask.mock.calls[0][0]).toContain("2");
      expect(hass.sentOf(SET_SCHEDULE)).toHaveLength(0);
    });

    it("writes the entries once confirmed", async () => {
      const { hass } = await importInto({ schedule: { "1": entry } }, true);

      const sent = hass.lastSent(SET_SCHEDULE).schedule_data as { entries: object };
      expect(Object.keys(sent.entries)).toEqual(["1"]);
    });

    it("lists the lock actions and permissions the file contains", async () => {
      const permission = lockEntry({
        time: "07:15",
        lock_mode: "user_permission",
        lock_action: null,
        permission: "granted",
      });
      const { ask } = await importInto(
        { schedule: { "1": lockEntry({}), "2": permission, "3": entry } },
        false,
        { domain: "lock", language: "de" },
      );

      const text = ask.mock.calls[0][0];
      expect(text).toMatch(/Mo, So 02:00: Entriegeln/);
      expect(text).toMatch(/Mo, So 07:15: .*Erteilt/);
      expect(text).not.toContain("06:30");
    });

    it("says in the user's language when the file is for another kind of device", async () => {
      const { ask } = await importInto(
        { schedule_domain: "light", schedule: { "1": entry } },
        false,
        { language: "de" },
      );

      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[0][0]).toContain("Licht");
      expect(ask.mock.calls[0][0]).toContain("Schalter");
    });

    it.each([{ schedule: { "1": null } }, { schedule: { "1": "on" } }, { entries: {} }, "null"])(
      "refuses %j without asking",
      async (content) => {
        const { card, hass, ask } = await importInto(content, true);

        expect(ask).not.toHaveBeenCalled();
        expect(hass.sentOf(SET_SCHEDULE)).toHaveLength(0);
        expect(textOf(card)).toContain("Invalid schedule data");
      },
    );

    it("refuses a file that is too large", async () => {
      const { card, ask } = await importInto(" ".repeat(1024 * 1024 + 1), true);

      expect(ask).not.toHaveBeenCalled();
      expect(textOf(card)).toContain("The file is too large");
    });

    it("names a missing right", async () => {
      const { card } = await importInto({ schedule: { "1": entry } }, true, {
        failure: { code: "unauthorized", message: "Insufficient permissions" },
      });

      expect(textOf(card)).toContain("You don't have permission to perform this action.");
    });
  });
});
