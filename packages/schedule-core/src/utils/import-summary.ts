/**
 * What an imported device schedule contains, for the question asked before it
 * is written. The file can come from anywhere, so nothing in it is assumed.
 */
import type { SimpleSchedule } from "../models/device-types";

export interface LockEntryLabels {
  weekdays: Record<string, string>;
  conditions: Record<string, string>;
  lockActions: Record<string, string>;
  permissions: Record<string, string>;
  /** Names an entry that grants or withdraws a user's permission. */
  permission: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether `value` has the shape of schedule entries: an object of objects. */
export function isScheduleEntries(value: unknown): value is SimpleSchedule {
  return isObject(value) && Object.values(value).every(isObject);
}

const labelOf = (labels: Record<string, string>, value: unknown): string =>
  Object.hasOwn(labels, String(value)) ? labels[String(value)] : String(value);

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** One line per entry that moves a lock or changes a user's permission. */
export function describeLockEntries(
  entries: Record<string, unknown>,
  labels: LockEntryLabels,
): string[] {
  return Object.values(entries)
    .filter(isObject)
    .flatMap((entry) => {
      const effects: string[] = [];
      if (entry.lock_action) effects.push(labelOf(labels.lockActions, entry.lock_action));
      if (entry.permission) {
        effects.push(`${labels.permission}: ${labelOf(labels.permissions, entry.permission)}`);
      }
      if (effects.length === 0) return [];

      const when = [
        listOf(entry.weekdays)
          .map((weekday) => labelOf(labels.weekdays, weekday))
          .join(", "),
        String(entry.time ?? ""),
        entry.condition && entry.condition !== "fixed_time"
          ? labelOf(labels.conditions, entry.condition)
          : "",
      ].filter(Boolean);
      const targets = listOf(entry.target_channels).map(String).join(", ");
      return [`${when.join(" ")}: ${effects.join(", ")}${targets ? ` (${targets})` : ""}`];
    });
}
