import { describeLockEntries, isScheduleEntries } from "./import-summary";

const labels = {
  weekdays: { MONDAY: "Mo", SUNDAY: "Su" },
  conditions: { astro: "Astro" },
  lockActions: { unlock_autorelock_end: "Unlock" },
  permissions: { granted: "Granted", not_granted: "Not granted" },
  permission: "Permission",
};

const lockEntry = (overrides: Record<string, unknown> = {}) => ({
  weekdays: ["MONDAY", "SUNDAY"],
  time: "02:00",
  condition: "fixed_time",
  target_channels: ["1_1"],
  lock_mode: "door_lock",
  lock_action: "unlock_autorelock_end",
  permission: null,
  ...overrides,
});

describe("describeLockEntries", () => {
  it("gives a line per lock action and permission, none for other entries", () => {
    expect(
      describeLockEntries(
        {
          "1": lockEntry(),
          "2": lockEntry({
            condition: "astro",
            lock_mode: "user_permission",
            lock_action: null,
            permission: "granted",
            target_channels: ["1_2", "1_3"],
          }),
          "3": lockEntry({ lock_mode: null, lock_action: null }),
        },
        labels,
      ),
    ).toEqual(["Mo, Su 02:00: Unlock (1_1)", "Mo, Su 02:00 Astro: Permission: Granted (1_2, 1_3)"]);
  });

  it("shows values it has no label for as they are", () => {
    expect(
      describeLockEntries({ "1": { lock_action: "other", weekdays: ["X"], time: 5 } }, labels),
    ).toEqual(["X 5: other"]);
  });
});

describe("isScheduleEntries", () => {
  it.each([
    [{ "1": lockEntry() }, true],
    [{}, true],
    [{ "1": null }, false],
    [{ "1": "on" }, false],
    [[lockEntry()], false],
    [null, false],
    ["x", false],
  ])("reads %j as %s", (value, expected) => {
    expect(isScheduleEntries(value)).toBe(expected);
  });
});
