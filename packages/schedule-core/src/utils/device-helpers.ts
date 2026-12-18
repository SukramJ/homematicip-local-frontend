/**
 * Device schedule helper utilities.
 */

import { DOMAIN_FIELD_CONFIG } from "../models/device-types";
import type {
  SimpleScheduleEntry,
  SimpleSchedule,
  SimpleScheduleEntryUI,
  ScheduleDomain,
  ConditionType,
  AstroType,
  DurationUnit,
  DeviceScheduleEntityAttributes,
} from "../models/device-types";

/**
 * Check if a schedule entry is active (has weekdays and target channels).
 */
export function isEntryActive(entry: SimpleScheduleEntry): boolean {
  return Boolean(
    Array.isArray(entry.weekdays) &&
    entry.weekdays.length > 0 &&
    Array.isArray(entry.target_channels) &&
    entry.target_channels.length > 0,
  );
}

/**
 * Convert SimpleSchedule to sorted list of UI entries.
 */
export function scheduleToUIEntries(schedule: SimpleSchedule): SimpleScheduleEntryUI[] {
  const entries: SimpleScheduleEntryUI[] = [];

  for (const [groupNo, entry] of Object.entries(schedule)) {
    entries.push({
      ...entry,
      groupNo,
      isActive: isEntryActive(entry),
    });
  }

  entries.sort((a, b) => a.time.localeCompare(b.time));

  return entries;
}

/**
 * Create an empty/default schedule entry.
 */
export function createEmptyEntry(domain?: ScheduleDomain): SimpleScheduleEntry {
  const base: SimpleScheduleEntry = {
    weekdays: [],
    time: "00:00",
    condition: "fixed_time",
    astro_type: null,
    astro_offset_minutes: 0,
    target_channels: [],
    level: 0,
    level_2: null,
    duration: null,
    ramp_time: null,
    lock_mode: null,
    lock_action: null,
    permission: null,
  };

  if (domain === "cover") {
    base.level_2 = 0;
  }

  if (domain === "lock") {
    base.lock_mode = "door_lock";
    base.lock_action = "lock_autorelock_end";
  }

  return base;
}

/**
 * Check if a condition type involves astro settings.
 */
export function isAstroCondition(condition: ConditionType): boolean {
  return condition !== "fixed_time";
}

// --- Duration Helpers ---

const DURATION_REGEX = /^(\d+(?:\.\d+)?)\s*(ms|s|min|h)$/;

/**
 * Reserved word for the CCU's "Dauerhaft": the (DURATION_BASE 1 h, factor 31)
 * pair reads back as this word and the word is written as that pair, on
 * `duration` and `ramp_time`. `null` means the field is not written at all,
 * so the device keeps whatever it holds.
 */
export const PERMANENT_DURATION = "permanent";

/**
 * Check whether a duration is the reserved word for "Dauerhaft".
 */
export function isPermanentDuration(duration: string | null | undefined): boolean {
  return typeof duration === "string" && duration.trim().toLowerCase() === PERMANENT_DURATION;
}

/**
 * Maximum factor of a timed duration: the CCU declares DURATION_FACTOR and
 * RAMP_TIME_FACTOR as 0..31, and its weekly-program editor accepts 31 at every
 * time base. Factor 31 at base 1 h is the CCU's "Dauerhaft", spelled
 * `PERMANENT_DURATION` here, so a timed value in hours stops at 30. Validation
 * rejects more and asks for the next-larger unit.
 */
export const DURATION_MAX_FACTOR = 31;

/**
 * Maximum value accepted per unit, considering that 100ms is one base step.
 */
const DURATION_MAX_VALUE_PER_UNIT: Record<DurationUnit, number> = {
  ms: DURATION_MAX_FACTOR * 100,
  s: DURATION_MAX_FACTOR,
  min: DURATION_MAX_FACTOR,
  h: DURATION_MAX_FACTOR - 1,
};

/**
 * Returns max value and step size for a unit (used by editors).
 */
export function getDurationLimits(unit: DurationUnit): { max: number; step: number } {
  return {
    max: DURATION_MAX_VALUE_PER_UNIT[unit],
    step: unit === "ms" ? 100 : 1,
  };
}

/**
 * Parse a duration string like "4h", "10s", "5min", "500ms".
 */
export function parseDuration(duration: string): { value: number; unit: DurationUnit } | null {
  const match = duration.trim().match(DURATION_REGEX);
  if (!match) return null;
  return { value: parseFloat(match[1]), unit: match[2] as DurationUnit };
}

/**
 * Build a duration string from value and unit.
 */
export function buildDuration(value: number, unit: DurationUnit): string {
  return `${value}${unit}`;
}

/**
 * Format duration for display.
 */
export function formatDurationDisplay(duration: string | null): string {
  if (!duration) return "-";
  const parsed = parseDuration(duration);
  if (!parsed) return duration;

  const unitLabels: Record<DurationUnit, string> = {
    ms: "ms",
    s: "s",
    min: "min",
    h: "h",
  };

  return `${parsed.value}${unitLabels[parsed.unit]}`;
}

/**
 * Validate a duration string.
 *
 * Format: integer or decimal value followed by `ms`, `s`, `min`, or `h`.
 * Range: factor 0..31 per unit (CCU limit), 0..30 for h. For ms, that is 0..3100.
 */
export function isValidDuration(duration: string): boolean {
  const parsed = parseDuration(duration);
  if (!parsed) return false;
  if (parsed.value < 0) return false;
  return parsed.value <= DURATION_MAX_VALUE_PER_UNIT[parsed.unit];
}

/**
 * Format level for display based on domain.
 * When binaryLabels are provided, they are used for binary domains (switch).
 * Otherwise falls back to English "Off"/"On".
 */
export function formatLevel(
  level: number,
  domain?: ScheduleDomain,
  binaryLabels?: { on: string; off: string },
): string {
  const config = domain ? DOMAIN_FIELD_CONFIG[domain] : undefined;
  if (config?.levelType === "binary") {
    const onLabel = binaryLabels?.on ?? "On";
    const offLabel = binaryLabels?.off ?? "Off";
    return level === 0 ? offLabel : onLabel;
  }
  const percentage = level * 100;
  return `${Math.round(percentage)}%`;
}

/**
 * Format astro time for display.
 */
export function formatAstroTime(astroType: AstroType, offsetMinutes: number): string {
  const baseLabel = astroType === "sunrise" ? "Sunrise" : "Sunset";

  if (offsetMinutes === 0) {
    return baseLabel;
  } else if (offsetMinutes > 0) {
    return `${baseLabel} +${offsetMinutes}m`;
  } else {
    return `${baseLabel} ${offsetMinutes}m`;
  }
}

/**
 * Labels needed to build a localized condition summary.
 */
export interface ConditionSummaryLabels {
  sunrise: string;
  sunset: string;
  or: string;
  ifBefore: string;
  ifAfter: string;
}

/**
 * Format an astro label with optional offset, using translated labels.
 */
function formatAstroLabel(
  astroType: AstroType | null,
  offsetMinutes: number,
  labels: ConditionSummaryLabels,
): string {
  const baseLabel = astroType === "sunset" ? labels.sunset : labels.sunrise;
  if (offsetMinutes === 0) return baseLabel;
  const sign = offsetMinutes > 0 ? "+" : "";
  return `${baseLabel} ${sign}${offsetMinutes}min`;
}

/**
 * Build a human-readable condition summary from a schedule entry.
 *
 * Examples (EN): "17:30", "Sunrise +20min", "Earliest: Sunrise -20min or 06:30"
 * Examples (DE): "17:30", "Sonnenaufgang +20min", "Frühestens: Sonnenaufgang -20min oder 06:30"
 */
export function formatConditionSummary(
  entry: Pick<SimpleScheduleEntry, "time" | "condition" | "astro_type" | "astro_offset_minutes">,
  conditionLabel: string,
  labels: ConditionSummaryLabels,
): string {
  const astro = formatAstroLabel(entry.astro_type, entry.astro_offset_minutes, labels);
  const time = entry.time;

  switch (entry.condition) {
    case "fixed_time":
      return time;
    case "astro":
      return astro;
    case "earliest":
      return `${conditionLabel}: ${astro} ${labels.or} ${time}`;
    case "latest":
      return `${conditionLabel}: ${astro} ${labels.or} ${time}`;
    case "fixed_if_before_astro":
      return `${time} ${labels.ifBefore} ${astro}`;
    case "astro_if_before_fixed":
      return `${astro} ${labels.ifBefore} ${time}`;
    case "fixed_if_after_astro":
      return `${time} ${labels.ifAfter} ${astro}`;
    case "astro_if_after_fixed":
      return `${astro} ${labels.ifAfter} ${time}`;
    default:
      return time;
  }
}

/**
 * Structured condition display with separate label and parameter details.
 */
export interface ConditionDisplay {
  /** Condition type label (e.g. "Astro", "Feste Zeit wenn vor Astro") */
  label: string;
  /** Parameter details (e.g. "Sonnenuntergang -10", "16:00 / Sonnenuntergang +10") */
  details: string;
}

/**
 * Build a structured condition display with separate label and details lines.
 *
 * Examples:
 *   fixed_time  → { label: "Feste Zeit",              details: "16:00" }
 *   astro       → { label: "Astro",                   details: "Sonnenuntergang -10" }
 *   earliest    → { label: "Frühester",               details: "Sonnenuntergang +10 / 16:00" }
 *   fixed_if_*  → { label: "Fest wenn vor Astro",     details: "16:00 / Sonnenuntergang +10" }
 */
export function formatConditionDisplay(
  entry: Pick<SimpleScheduleEntry, "time" | "condition" | "astro_type" | "astro_offset_minutes">,
  conditionLabel: string,
  labels: ConditionSummaryLabels,
): ConditionDisplay {
  const astro = formatAstroLabel(entry.astro_type, entry.astro_offset_minutes, labels);
  const time = entry.time;

  switch (entry.condition) {
    case "fixed_time":
      return { label: conditionLabel, details: time };
    case "astro":
      return { label: conditionLabel, details: astro };
    case "earliest":
    case "latest":
      return { label: conditionLabel, details: `${astro} / ${time}` };
    case "fixed_if_before_astro":
    case "fixed_if_after_astro":
      return { label: conditionLabel, details: `${time} / ${astro}` };
    case "astro_if_before_fixed":
    case "astro_if_after_fixed":
      return { label: conditionLabel, details: `${astro} / ${time}` };
    default:
      return { label: conditionLabel, details: time };
  }
}

/**
 * Strip null values and default optional fields from a schedule entry
 * for the backend Pydantic model (extra="forbid").
 */
export function entryToBackend(entry: SimpleScheduleEntry): Record<string, unknown> {
  const result: Record<string, unknown> = {
    weekdays: entry.weekdays,
    time: entry.time,
    target_channels: entry.target_channels,
    level: entry.level,
  };

  if (entry.condition !== "fixed_time") {
    result.condition = entry.condition;
  }
  if (entry.astro_type !== null) {
    result.astro_type = entry.astro_type;
  }
  if (entry.astro_offset_minutes !== 0) {
    result.astro_offset_minutes = entry.astro_offset_minutes;
  }
  if (entry.level_2 !== null) {
    result.level_2 = entry.level_2;
  }
  if (entry.duration !== null) {
    result.duration = entry.duration;
  }
  if (entry.ramp_time !== null) {
    result.ramp_time = entry.ramp_time;
  }
  if (entry.lock_mode !== null) {
    result.lock_mode = entry.lock_mode;
  }
  if (entry.lock_action !== null) {
    result.lock_action = entry.lock_action;
  }
  if (entry.permission !== null) {
    result.permission = entry.permission;
  }

  return result;
}

/**
 * Convert a full SimpleSchedule to the backend format.
 */
export function scheduleToBackend(
  schedule: SimpleSchedule,
): Record<string, Record<string, unknown>> {
  const result: Record<string, Record<string, unknown>> = {};
  for (const [key, entry] of Object.entries(schedule)) {
    result[key] = entryToBackend(entry);
  }
  return result;
}

/**
 * Check if entity attributes indicate a valid v1.0 non-climate schedule entity.
 */
export function isValidScheduleEntity(attributes: DeviceScheduleEntityAttributes): boolean {
  return attributes.schedule_type === "default";
}
