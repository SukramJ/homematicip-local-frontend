# CLAUDE.md - AI Development Guide

This document provides comprehensive context for AI assistants working with the HomematicIP Local Frontend monorepo.

## Project Overview

**Name**: HomematicIP Local Frontend
**Type**: npm workspaces monorepo (shared library + custom Lovelace cards)
**Primary Language**: TypeScript 5.9+
**Framework**: Lit 3.0 (Web Components)
**Build System**: TypeScript compiler (schedule-core, schedule-ui) + Rollup (cards, config panel)
**Testing**: Vitest 4 + jsdom (every Lit package), Jest 30 with ts-jest (schedule-core)
**Linting**: ESLint 9 (flat config) + Prettier
**Git Hooks**: Husky + lint-staged

## Repository Structure

```
homematicip-local-frontend/
├── packages/
│   ├── schedule-core/                      # @hmip/schedule-core (v1.0.0)
│   │   ├── src/
│   │   │   ├── index.ts                    # Public API exports
│   │   │   ├── adapters/
│   │   │   │   ├── types.ts                # Adapter interfaces
│   │   │   │   ├── service-adapter.ts      # hass.callService adapter (HACS cards)
│   │   │   │   └── websocket-adapter.ts    # hass.callWS adapter (config panel)
│   │   │   ├── models/
│   │   │   │   ├── common-types.ts         # Weekday, HomeAssistant, HassEntity
│   │   │   │   ├── climate-types.ts        # TimeBlock, WeekdayData, SimpleProfileData
│   │   │   │   └── device-types.ts         # SimpleScheduleEntry, ScheduleDomain, DOMAIN_FIELD_CONFIG
│   │   │   ├── localization/
│   │   │   │   ├── index.ts                # getTranslations, formatString, getDomainLabel
│   │   │   │   ├── types.ts                # ScheduleTranslations type
│   │   │   │   ├── en.ts                   # English translations
│   │   │   │   └── de.ts                   # German translations
│   │   │   └── utils/
│   │   │       ├── time.ts                 # Time parsing, formatting, conversion
│   │   │       ├── colors.ts               # Temperature color mapping
│   │   │       ├── converters.ts           # Schedule parsing and conversion
│   │   │       ├── device-helpers.ts       # Device schedule helpers
│   │   │       ├── device-address.ts       # Device address extraction
│   │   │       ├── history.ts              # UndoRedoHistory class
│   │   │       ├── validation.ts           # Schedule validation
│   │   │       ├── import-export.ts        # JSON import/export
│   │   │       └── *.test.ts              # Unit tests (co-located)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   ├── schedule-ui/                        # @hmip/schedule-ui (v1.0.0)
│   │   ├── src/
│   │   │   ├── index.ts                    # Public exports
│   │   │   ├── types.ts                    # Translation interfaces, event detail types
│   │   │   ├── schedule-grid.ts            # <hmip-schedule-grid> — climate timeline
│   │   │   ├── schedule-editor.ts          # <hmip-schedule-editor> — climate edit dialog
│   │   │   ├── device-schedule-list.ts     # <hmip-device-schedule-list> — device event list
│   │   │   ├── device-schedule-editor.ts   # <hmip-device-schedule-editor> — device edit dialog
│   │   │   └── styles/
│   │   │       ├── grid-styles.ts          # Climate grid CSS
│   │   │       ├── editor-styles.ts        # Climate editor CSS
│   │   │       ├── device-list-styles.ts   # Device list CSS
│   │   │       └── device-editor-styles.ts # Device editor CSS
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── climate-schedule-card/              # @hmip/climate-schedule-card (v0.10.0)
│   │   ├── src/
│   │   │   ├── card.ts                     # Main Lit component (thin wrapper)
│   │   │   ├── editor.ts                   # Visual config editor
│   │   │   ├── types.ts                    # Card config types (re-exports from core)
│   │   │   └── localization.ts             # Card-specific UI translations
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── rollup.config.mjs
│   ├── schedule-card/                      # @hmip/schedule-card (v0.1.0)
│   │   ├── src/
│   │   │   ├── card.ts                     # Main Lit component (thin wrapper)
│   │   │   ├── editor.ts                   # Visual config editor
│   │   │   ├── types.ts                    # Card config types (re-exports from core)
│   │   │   └── localization.ts             # Card-specific UI translations
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── rollup.config.mjs
│   └── config-panel/                       # @hmip/config-panel (v1.0.0)
│       ├── src/
│       │   ├── homematic-config.ts         # Main entry point & view router
│       │   ├── api.ts                      # WebSocket API client
│       │   ├── types.ts                    # Panel-specific types
│       │   ├── styles.ts                   # Shared CSS styles
│       │   ├── localize.ts                 # i18n: flatten, cache, placeholder substitution
│       │   ├── ha-helpers.ts               # HA dialog/toast helpers
│       │   ├── safe-element.ts             # Safe element utilities
│       │   ├── json.d.ts                   # JSON module declaration
│       │   ├── views/                      # Panel views
│       │   │   ├── device-list.ts          # Device list with search & interface grouping
│       │   │   ├── device-detail.ts        # Device detail & channel list
│       │   │   ├── channel-config.ts       # Channel paramset editor
│       │   │   ├── device-schedule.ts      # Device schedule editing
│       │   │   ├── device-links.ts         # Device links view
│       │   │   ├── link-config.ts          # Link configuration view
│       │   │   ├── add-link.ts             # Add device link view
│       │   │   └── change-history.ts       # Change history view
│       │   └── components/                 # Reusable form components
│       │       ├── config-form.ts          # Form schema renderer
│       │       ├── form-parameter.ts       # Parameter widget renderer
│       │       └── form-time-selector.ts   # Time selection widget
│       ├── translations/
│       │   ├── en.json                     # English translations
│       │   └── de.json                     # German translations
│       ├── package.json
│       ├── tsconfig.json
│       └── rollup.config.mjs
├── scripts/
│   ├── deploy.sh                           # Deploy built card to standalone repo
│   └── release.sh                          # Full release workflow (validate → deploy → tag)
├── .github/workflows/
│   ├── ci.yml                              # GitHub Actions CI
│   └── release.yml                         # Release pipeline (on card tags)
├── test-utils/                             # Shared test helpers (alias @hmip/test-utils)
│   ├── index.ts                            # Re-exports
│   ├── setup.ts                            # jsdom polyfills, ha-* stubs, DOM cleanup
│   ├── hass.ts                             # createHass, hassEntity, statesOf
│   ├── dom.ts                              # mount, query helpers, textOf, eventSpy
│   ├── ha-stubs.ts                         # Stand-ins for HA's ha-* elements
│   ├── dialog.ts                           # Answer the panel's <dialog>
│   ├── file.ts                             # Answer a file picker
│   └── fixtures.ts                         # Typed backend payload builders
├── tsconfig.base.json                      # Shared TypeScript base config
├── tsconfig.test.json                      # Type-checks test-utils and the *.test.ts files
├── eslint.config.mjs                       # ESLint 9 flat config
├── .prettierrc                             # Prettier config
├── .editorconfig                           # EditorConfig
├── .gitignore
├── jest.config.js                          # Root Jest config (schedule-core project)
├── vitest.config.ts                        # Vitest projects for the Lit packages
└── package.json                            # Workspace root
```

## Package Architecture

### Dependency Graph

```
climate-schedule-card ──→ schedule-ui ──→ schedule-core
         │                     ▲                ▲
         └──→ lit              │                │
                        schedule-card ──→ schedule-ui
                               │                ▲
                               └──→ lit         │
                                          config-panel
                                                │
                                                └──→ lit
```

All card and panel packages depend on `@hmip/schedule-ui` and `@hmip/schedule-core` (workspace dependencies). Build order: `schedule-core` → `schedule-ui` → card/panel packages. Libraries are compiled with `tsc`, consumer packages bundle everything via Rollup.

### @hmip/schedule-core

The shared library providing all schedule logic. Compiled with `tsc` to `dist/` with declaration files.

**Exports** (via `src/index.ts`):

- **Models**: `Weekday`, `HomeAssistant`, `HassEntity`, `WEEKDAYS`, `TimeBlock`, `ScheduleSlot`, `WeekdayData`, `SimpleWeekdayData`, `SimpleProfileData`, `ClimateScheduleEntityAttributes`, `SimpleScheduleEntry`, `SimpleSchedule`, `ScheduleData`, `DeviceScheduleEntityAttributes`, `ScheduleDomain`, `ConditionType`, `AstroType`, `CONDITION_TYPES`, `DOMAIN_FIELD_CONFIG`, `DURATION_UNITS`
- **Utils**: `timeToMinutes`, `minutesToTime`, `formatTime`, `parseTime`, `isValidTime`, `roundTimeToQuarter`, `formatTimeFromParts`, `getTemperatureColor`, `getTemperatureGradient`, `formatTemperature`, `getDeviceAddress`, `UndoRedoHistory`
- **Converters**: `parseWeekdaySchedule`, `parseSimpleWeekdaySchedule`, `timeBlocksToWeekdayData`, `timeBlocksToSimpleWeekdayData`, `convertToBackendFormat`, `calculateBaseTemperature`, `mergeConsecutiveBlocks`, `insertBlockWithSplitting`, `fillGapsWithBaseTemperature`, `sortBlocksChronologically`, `getScheduleApiVersion`, `getProfileFromPresetMode`, `getActiveProfileFromIndex`
- **Validation**: `validateTimeBlocks`, `validateWeekdayData`, `validateSimpleWeekdayData`, `validateProfileData`, `validateSimpleProfileData`, `validateEntry`
- **Device Helpers**: `isEntryActive`, `scheduleToUIEntries`, `createEmptyEntry`, `isAstroCondition`, `parseDuration`, `buildDuration`, `formatDurationDisplay`, `isValidDuration`, `formatLevel`, `formatAstroTime`, `entryToBackend`, `scheduleToBackend`, `isValidScheduleEntity`
- **Import/Export**: `downloadJson`, `readJsonFile`
- **Localization**: `getTranslations`, `formatString`, `getDomainLabel`
- **Adapters**: `ServiceClimateScheduleAdapter`, `ServiceDeviceScheduleAdapter`, `WebSocketClimateScheduleAdapter`, `WebSocketDeviceScheduleAdapter`

### @hmip/schedule-ui

Shared Lit web components for schedule editing. Compiled with `tsc` to `dist/` with declaration files. Used by both HACS cards and the config panel for a consistent UX.

**Components**:

| Component                  | Element                         | Purpose                                                                                               |
| -------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `HmipScheduleGrid`         | `<hmip-schedule-grid>`          | Visual 7-day climate timeline with color-coded temperature blocks, copy/paste, current time indicator |
| `HmipScheduleEditor`       | `<hmip-schedule-editor>`        | Climate schedule edit dialog with weekday tabs, undo/redo, inline slot editing, validation            |
| `HmipDeviceScheduleList`   | `<hmip-device-schedule-list>`   | Device event list grouped by weekday with edit/delete/add buttons                                     |
| `HmipDeviceScheduleEditor` | `<hmip-device-schedule-editor>` | Device event editor dialog with time, condition, weekdays, level, duration, ramp time, channels       |

**Translation Interfaces**: Components receive translations via typed interfaces (`GridTranslations`, `EditorTranslations`, `DeviceListTranslations`, `DeviceEditorTranslations`). Each consumer builds these from its own i18n system (card `localization.ts` or panel `localize()`).

**Event-based communication**: Components dispatch typed `CustomEvent`s instead of calling APIs directly:

- Climate grid: `weekday-click`, `copy-schedule`, `paste-schedule`
- Climate editor: `save-schedule`, `validation-failed`, `editor-closed`
- Device list: `add-event`, `edit-event`, `delete-event`
- Device editor: `save-event`, `editor-closed`

#### Climate editor: per-weekday drafts

`<hmip-schedule-editor>` edits several weekdays in one dialog session. Switching
tabs stashes the current weekday in `_drafts` and restores the target's draft, so
leaving a tab never drops unsaved work — it used to re-parse `scheduleData` and
silently revert everything (issue #95). Three things follow from that:

- **`save-schedule` carries `{ days: SaveScheduleDay[] }`**, not a single
  weekday. The backend stores one weekday per call, so a consumer loops over
  `days` sequentially and lets the first failure abort the rest. Weekdays already
  written stay marked as changed; saving again just rewrites them, which is
  idempotent.
- **A weekday counts as changed** when `timeBlocksToSimpleWeekdayData()` of its
  current state differs from the same serialization taken when it was first
  shown — so an edit that lands back on the stored value clears its marker. The
  changed tabs carry a `.dirty` dot and the footer button switches from `save` to
  `saveAll`.
- **Closing with unsaved changes shows an in-dialog discard prompt.** Escape and
  a scrim click close `ha-dialog` outright (HA 2026.3 dropped `escapeKeyAction` /
  `scrimClickAction`), so `_dialogEpoch` keys the dialog and rebuilds it to bring
  the prompt back into view.

The two save buttons are deliberately named apart: the inline one applies a row
to the draft (`saveSlot` — "Apply" / "Übernehmen"), the footer one writes to the
backend (`save` / `saveAll`). Naming both "Save" is what made the data loss look
like a broken save button in the first place.

### @hmip/climate-schedule-card

Lovelace card for thermostat schedule editing. Thin wrapper around `@hmip/schedule-ui` components. Bundled with Rollup into a single ES module.

**Custom element**: `homematicip-local-climate-schedule-card`
**Output**: `dist/homematicip-local-climate-schedule-card.js`

The card manages entity/profile state, service calls, import/export, and config editing. Rendering and editing logic is delegated to `<hmip-schedule-grid>` and `<hmip-schedule-editor>`.

### @hmip/schedule-card

Lovelace card for device schedule editing (switches, lights, covers, valves). Thin wrapper around `@hmip/schedule-ui` components. Bundled with Rollup into a single ES module.

**Custom element**: `homematicip-local-schedule-card`
**Output**: `dist/homematicip-local-schedule-card.js`

The card manages entity/config state, service calls, import/export, and loading/error states. Rendering and editing logic is delegated to `<hmip-device-schedule-list>` and `<hmip-device-schedule-editor>`.

### @hmip/config-panel

Integration config panel for device configuration, paramset editing, device linking, and schedule management. Bundled with Rollup into a single ES module that is deployed to the integration's `frontend/` directory.

**Custom element**: `homematic-config`
**Output**: `dist/homematic-config.js`
**Deployment**: Copied to `homematicip_local/custom_components/homematicip_local/frontend/homematic-config.js`

Unlike the card packages, the config panel:

- Has no standalone HACS distribution repo (it's part of the integration)
- Uses its own i18n system (JSON-based translations in `translations/`)
- Communicates via WebSocket API (`hass.callWS`) rather than service calls
- Does not generate declaration files (not a library)

## Schedule Data Models

### Climate Schedules

Two API versions:

**v1 (Slot-based)**: 13 time slots per day with `ENDTIME` and `TEMPERATURE`:

```typescript
interface ScheduleSlot {
  ENDTIME: string; // "HH:MM"
  TEMPERATURE: number;
}

interface WeekdayData {
  [slot: string]: ScheduleSlot; // Keys "1"-"13"
}
```

**v2 (Period-based)**: Base temperature with deviation periods:

```typescript
interface SimpleWeekdayData {
  base_temperature: number;
  periods: SimpleSchedulePeriod[];
}

interface SimpleSchedulePeriod {
  starttime: string; // "HH:MM"
  endtime: string; // "HH:MM"
  temperature: number;
}
```

Both are converted to `TimeBlock[]` internally for display and editing:

```typescript
interface TimeBlock {
  startTime: string;
  startMinutes: number;
  endTime: string;
  endMinutes: number;
  temperature: number;
  slot: number;
}
```

### Device Schedules

Event-based scheduling for switches, lights, covers, and valves:

```typescript
interface SimpleScheduleEntry {
  weekdays: Weekday[];
  time: string;
  condition: ConditionType; // "fixed_time" | "astro" | etc.
  astro_type: AstroType | null; // "sunrise" | "sunset"
  astro_offset_minutes: number;
  target_channels: string[];
  level: number; // 0/1 for switches, 0.0-1.0 for dimmers
  level_2: number | null; // Slat position for covers
  duration: string | null; // "5min", "1h30min"
  ramp_time: string | null; // Light ramp time
}

type SimpleSchedule = Record<string, SimpleScheduleEntry>; // Keys "1"-"24"
```

Domain-specific behavior is driven by `DOMAIN_FIELD_CONFIG`:

```typescript
const DOMAIN_FIELD_CONFIG: Record<ScheduleDomain, DomainFieldConfig> = {
  switch: { levelType: "binary", hasLevel2: false, hasDuration: true, hasRampTime: false },
  light: { levelType: "percentage", hasLevel2: false, hasDuration: true, hasRampTime: true },
  cover: { levelType: "percentage", hasLevel2: true, hasDuration: false, hasRampTime: false },
  valve: { levelType: "percentage", hasLevel2: false, hasDuration: true, hasRampTime: false },
};
```

## Adapter Pattern

Two adapter implementations for communicating with Home Assistant:

### Service Adapter (HACS cards)

Used by standalone Lovelace cards. Calls `hass.callService("homematicip_local", ...)`:

```typescript
class ServiceClimateScheduleAdapter implements ClimateScheduleAdapter
class ServiceDeviceScheduleAdapter implements DeviceScheduleAdapter
```

### WebSocket Adapter (Config panel)

Used by the integration's built-in config panel. Calls `hass.callWS({type: "homematicip_local/config/..."})`:

```typescript
class WebSocketClimateScheduleAdapter implements ClimateScheduleAdapter
class WebSocketDeviceScheduleAdapter implements DeviceScheduleAdapter
```

### Adapter Interfaces

```typescript
interface ClimateScheduleAdapter {
  getScheduleProfile(deviceAddress: string, profile: string): Promise<SimpleProfileData>;
  setScheduleWeekday(params: { ... }): Promise<void>;
  setActiveProfile(deviceAddress: string, profile: string): Promise<void>;
  reloadDeviceConfig(deviceAddress: string): Promise<void>;
}

interface DeviceScheduleAdapter {
  getSchedule(deviceAddress: string): Promise<SimpleSchedule>;
  setSchedule(deviceAddress: string, scheduleData: { ... }): Promise<void>;
  reloadDeviceConfig(deviceAddress: string): Promise<void>;
}
```

## Localization

Centralized in `schedule-core` with card-specific extensions.

**Supported languages**: English (`en`), German (`de`)

**Core translations** (`ScheduleTranslations` type):

- `weekdays.short` / `weekdays.long` - Day name labels
- `domains` - Device type labels (switch, light, cover, valve)
- `conditions` - Trigger condition labels
- `common` - Shared UI labels (schedule, loading, entityNotFound, save, cancel, etc.)
- `climate` - Climate-specific labels (from, to, baseTemperature, etc.)
- `device` - Device-specific labels (level, slat, addEvent, etc.)
- `errors` - Error messages
- `warnings` - Warning labels
- `validationMessages` - Validation error messages (keyed by `ClimateValidationMessageKey`)

**Usage**:

```typescript
import { getTranslations, formatString, getDomainLabel } from "@hmip/schedule-core";

const t = getTranslations("de");
const msg = formatString(t.errors.failedToSaveSchedule, { entity: "climate.foo" });
const label = getDomainLabel("switch", "de");
```

Card packages extend core translations with card-specific UI strings in their own `localization.ts`.

## TypeScript Configuration

### Base Config (`tsconfig.base.json`)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noImplicitAny": true,
    "noImplicitReturns": true,
    "experimentalDecorators": true,
    "useDefineForClassFields": false,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

All packages extend this base. Card and panel packages add `moduleResolution: "bundler"` and reference `schedule-core` and `schedule-ui` via TypeScript project references.

## Build Process

### schedule-core

Compiled with `tsc` to `dist/` with type declarations. Must be built first (no dependencies on other workspace packages).

### schedule-ui

Compiled with `tsc` to `dist/` with type declarations. Depends on `schedule-core` and must be built after it, but before card/panel packages.

### Card and panel packages

Bundled with Rollup:

1. TypeScript compilation via `@rollup/plugin-typescript`
2. Node module resolution (browser mode) via `@rollup/plugin-node-resolve`
3. CommonJS interop via `@rollup/plugin-commonjs`
4. Environment variable replacement (`NODE_ENV=production`)
5. Terser minification with `drop_console` and 2-pass compression

Output: Single ES module `.js` file per card (all dependencies bundled, no externals).

## Testing

### Two Runners, One Reason

- **Vitest 4** (`vitest.config.ts`) — every package that imports Lit
- **Jest 30** with `ts-jest` (`packages/schedule-core/jest.config.js`) — `schedule-core` only

The split is not a preference. Lit 3 ships ESM only, which Jest can load solely
through `--experimental-vm-modules`, and mocking under that flag requires
`jest.unstable_mockModule` plus dynamic imports in every file. Vitest is
ESM-native, so the Lit packages run there. `schedule-core` imports no Lit, its
213 tests pass under ts-jest' CommonJS transform, and rewriting them would buy
nothing — so it stays.

Both runners use `jsdom` and co-locate tests with the source: `*.test.ts` next
to `*.ts`.

### Running Tests

```bash
make test                   # Everything: Jest (schedule-core) then Vitest
make test-core              # schedule-core only (Jest)
make test-vitest            # The Lit packages only (Vitest)
make test-pkg PKG=config-panel   # A single Vitest project
make test-watch             # Vitest in watch mode
make test-watch-core        # schedule-core in watch mode
```

### Coverage

```bash
make test-coverage          # Vitest, v8 provider → coverage/index.html
make test-coverage-core     # Jest, schedule-core
```

Coverage is collected from `src/**/*.ts`, excluding `.d.ts`, `.test.ts`,
`index.ts` and the style modules.

### Shared Test Helpers (`test-utils/`)

Imported through the `@hmip/test-utils` alias. Root-level rather than a
workspace package, so it stays out of `build`, `type-check --workspaces` and the
release scripts.

| Module        | Provides                                                                                |
| ------------- | --------------------------------------------------------------------------------------- |
| `hass.ts`     | `createHass()`, `hassEntity()`, `statesOf()`                                            |
| `dom.ts`      | `mount()`, `update()`, `click()`, `query*()`, `deepQuery*()`, `textOf()`, `eventSpy()`  |
| `ha-stubs.ts` | `registerHaStubs()`, `selectOption()`, `setChecked()`, `setValue()`, `optionsOf()`      |
| `fixtures.ts` | `deviceInfo()`, `channelInfo()`, `formSchema()`, `formParameter()`, `userPermissions()` |
| `dialog.ts`   | `installDialogStub()`, `openDialog()`, `answerDialog()` for the panel's `<dialog>`       |
| `file.ts`     | `pickFile()` answers the file picker an import opens                                    |
| `setup.ts`    | jsdom polyfills, HA stub registration, per-test DOM cleanup (loaded automatically)      |

**`createHass()` is the whole seam.** Every API call in every package goes
through `hass.callWS()`, so a fake `hass` replaces the backend without mocking a
single module:

```ts
const hass = createHass({ ws: { "homematicip_local/config/list_devices": { devices: [deviceInfo()] } } });
const list = await mount<HmDeviceList>("hm-device-list", { hass, entryId: "entry-1" });

expect(hass.lastSent("homematicip_local/config/list_devices")).toEqual({ ... });
```

A command with no registered response **rejects with a message naming the type**,
so a forgotten stub fails where it happens instead of surfacing later as an
unrelated render error. Use `hass.respond()` to change a response mid-test and
`hass.failWith()` to exercise error paths.

The fake is built on the wider `@hmip/schedule-core` `HomeAssistant` shape, which
structurally satisfies the `@hmip/panel-api` one — the panel reads
`config.language`, the cards read `language` / `locale.language`, and one helper
serves both.

### Things That Bite

- **`mount()` throws on an unregistered tag.** Almost always a missing
  side-effect import (`import "./device-list"`). An unregistered element would
  otherwise render as a silently empty `HTMLElement`.
- **jsdom has no `adoptedStyleSheets`**, so Lit injects a `<style>` element into
  the shadow root. `textOf()` strips it; raw `textContent` returns the CSS too.
- **`registerHaStubs()` defines `ha-list-virtualized`**, which makes
  `hm-device-list` take its virtualized branch above 100 devices. The stub
  renders no rows, so list tests should stay under that threshold.
- **Aliases resolve to sources, not `dist/`.** Tests never need a build first,
  and they fail against the code as written rather than as last compiled.
- **Test files are excluded from every build tsconfig**, so they never reach
  `dist/`. They are type-checked by `tsconfig.test.json` instead
  (`npm run type-check:tests`, part of `make type-check`). `exclude` globs do not
  traverse `../`, which is why `status-card` lists the sibling test paths
  explicitly.

### Current Test Coverage

**schedule-core (Jest)** — 9 suites, 213 tests: `utils/time`, `utils/colors`,
`utils/device-address`, `utils/device-helpers`, `utils/history`,
`utils/validation`, `utils/converters`, `localization/localization`,
`models/types`.

**Lit packages (Vitest)** — 15 files, 174 tests:

| Package                 | Suites                                                                                                                         | Covers                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `panel-api`             | `radio-levels`, `config-api`                                                                                                   | Level pairing/filtering/severity, WS message shape, response unwrapping                                                                          |
| `schedule-ui`           | `schedule-grid`, `schedule-editor`                                                                                             | Weekday columns, gap filling, copy/paste events, read-only mode; per-weekday drafts, dirty marking, multi-day save, discard prompt               |
| `config-panel`          | `localize`, `unsaved-guard`, `safe-element`, `breadcrumb`, `views/device-list`, `views/ccu-dashboard`, `views/device-schedule` | Translation fallbacks, navigation-click matrix, duplicate registration, grouping/sort/search/retry, RSSI columns, active-profile marking by name |
| `climate-schedule-card` | `localization`, `card`                                                                                                         | Language normalization, `setConfig` forms, render error branches, one save call per changed weekday                                              |
| `schedule-card`         | `card`                                                                                                                         | Stub config, entity compatibility, loading state                                                                                                 |
| `status-card`           | `helpers`                                                                                                                      | Config-entry options, graceful failure                                                                                                           |

## Development Workflow

### Commands

The `Makefile` is the entry point for all development commands. It wraps the npm
scripts in `package.json` (which stay the single source of truth), adds the build
dependency ordering (`schedule-core` → `schedule-ui` → cards/panel) and installs
dependencies on demand, so any target works on a fresh clone. Run `make help` for
the full target list.

```bash
make install-dev          # Install dependencies (updates package-lock.json if needed)
make install              # Reproducible install from package-lock.json (npm ci)
make build                # Build all packages (core → ui → cards/panel)
make build-core           # Build schedule-core only
make build-ui             # Build schedule-ui only (builds schedule-core first)
make build-libs           # Build all libraries (core, ui, panel-api)
make test                 # Run all tests (Jest for schedule-core, Vitest for the rest)
make test-vitest          # Vitest suites only
make test-pkg PKG=<name>  # One Vitest project
make lint                 # ESLint check
make lint-fix             # ESLint auto-fix
make format               # Prettier format
make format-check         # Prettier check
make type-check           # TypeScript check (all packages + the test files)
make validate             # Full pipeline: lint + type-check + test + build
make ci                   # What GitHub Actions runs (clean install first)
make versions             # Show the current version of every package
make clean                # Remove all dist/ directories
make distclean            # Also remove node_modules
```

Single packages: `make build-config-panel`, `make build-status-card`,
`make build-climate-card`, `make build-schedule-card`.

### Pre-commit Hooks

Husky + lint-staged run automatically on commit:

- `*.ts` files: ESLint auto-fix + Prettier
- `*.{js,mjs,json,md}` files: Prettier

### CI Pipeline (GitHub Actions)

Runs on push/PR to `main`:

- Node.js matrix: 22.x, 24.x (vitest 5 and jsdom 30 require Node 22+)
- Steps: install, lint, type-check, test, build

## Common Development Tasks

### Adding a Utility Function

1. Add function to the appropriate file in `packages/schedule-core/src/utils/`
2. Export from `packages/schedule-core/src/index.ts`
3. Write tests in a co-located `.test.ts` file
4. Run `make validate`

### Adding a New Type

1. Add to the appropriate file in `packages/schedule-core/src/models/`
2. Export from `packages/schedule-core/src/index.ts`
3. Import in card packages via `@hmip/schedule-core`

### Adding Translations

1. Add key to `ScheduleTranslations` type in `packages/schedule-core/src/localization/types.ts`
2. Add English text in `packages/schedule-core/src/localization/en.ts`
3. Add German text in `packages/schedule-core/src/localization/de.ts`
4. For card-specific strings, add to the card's `src/localization.ts` instead

### Adding a Test to a Lit Package

1. Create `<module>.test.ts` next to the module (any package but `schedule-core`)
2. Import the helpers from `@hmip/test-utils` and the component for its side effect:
   `import "./device-list";`
3. Build the backend with `createHass({ ws: { "<command type>": <response> } })` —
   register every command the code under test sends, or it will reject
4. `await mount<T>(tag, props)`, assert with `query*` / `textOf` / `eventSpy`
5. `make test-pkg PKG=<package>` while iterating, `make validate` before committing

### Modifying a Schedule UI Component

1. Edit files in `packages/schedule-ui/src/`
2. Components use properties (in) and CustomEvents (out) — no direct API calls
3. Translation strings come via typed translation interfaces, not hardcoded
4. Styles are in separate files under `src/styles/`
5. After changes, rebuild with `make build-ui` then rebuild consumers
6. Both cards and the config panel use these components — test both UX paths
7. Run `make validate` before committing

### Modifying a Card

1. Edit files in `packages/<card>/src/`
2. Use `make watch-<card>` for live rebuilding (e.g. `make watch-status-card`)
3. Import shared logic from `@hmip/schedule-core`
4. Import shared UI components from `@hmip/schedule-ui`
5. Run `make validate` before committing

### Adding a New Adapter

1. Define the interface in `packages/schedule-core/src/adapters/types.ts`
2. Implement in a new file under `packages/schedule-core/src/adapters/`
3. Export from `packages/schedule-core/src/index.ts`

## Code Style

### TypeScript

- Strict mode enabled
- No `any` without justification (warned by ESLint)
- Unused variables prefixed with `_`
- ES2022 target

### Formatting (Prettier)

- Semicolons: yes
- Trailing commas: all
- Single quotes: no (double quotes)
- Print width: 100
- Tab width: 2
- Arrow parens: always
- End of line: LF

### ESLint Rules

- `@typescript-eslint/no-explicit-any`: warn
- `@typescript-eslint/no-unused-vars`: error (args prefixed with `_` allowed)
- `@typescript-eslint/explicit-module-boundary-types`: off

## Home Assistant Integration

### Service Calls

The cards communicate with the HomematicIP Local integration via service calls:

| Service                                          | Used By       | Purpose                     |
| ------------------------------------------------ | ------------- | --------------------------- |
| `homematicip_local.set_schedule_simple_weekday`  | Climate card  | Save simple format schedule |
| `homematicip_local.set_schedule_profile_weekday` | Climate card  | Save legacy format schedule |
| `homematicip_local.set_schedule_active_profile`  | Climate card  | Load profile data           |
| `homematicip_local.set_schedule`                 | Schedule card | Save device schedule        |
| `homematicip_local.reload_device_config`         | Both cards    | Force device config reload  |

### Entity Attributes

**Climate entities** expose:

- `schedule_data` - Schedule data (SimpleProfileData)
- `active_profile` - Currently active profile name (see [Profile Concepts](#climate-schedule-profile-concepts))
- `available_profiles` - List of profile names
- `preset_mode` - Current device preset (v1, maps to active profile on device)
- `device_active_profile_index` - Active profile index on the physical device (v2)
- `schedule_api_version` - `"v1"` or `"v2"`
- `min_temp` / `max_temp` / `target_temp_step` - Temperature constraints
- `interface_id` / `address` - Device identifiers

**Device entities** expose:

- `schedule_data` - Schedule data (ScheduleData with entries)
- `schedule_domain` - Device type (switch, light, cover, valve)
- `max_entries` - Maximum schedule entries
- `available_target_channels` - Channel info for multi-channel devices
- `schedule_api_version` - API version
- `interface_id` / `address` - Device identifiers

### Climate Schedule Profile Concepts

**IMPORTANT**: There are two distinct profile concepts that must not be confused:

1. **Current schedule profile** (`active_profile` / `current_schedule_profile`): Which schedule profile's data is currently loaded and displayed in the UI. This is a **display-only** selection — changing it loads different schedule data but does **not** change any device setting. Both the config panel (via WebSocket `get_schedule_profile`) and the cards track this.

2. **Device active profile** (`preset_mode` for v1, `device_active_profile_index` for v2): The profile that is actually active on the **physical device**. Changing this tells the thermostat which schedule to follow. Set via `set_climate_active_profile` / `setClimateActiveProfile`.

**Where each is available**:

| Context                    | Current schedule profile     | Device active profile                                   |
| -------------------------- | ---------------------------- | ------------------------------------------------------- |
| Climate entity attributes  | `active_profile`             | `preset_mode` (v1) / `device_active_profile_index` (v2) |
| Config panel WebSocket API | `active_profile` in response | Not directly available                                  |
| Climate schedule card      | `_currentProfile`            | `_activeDeviceProfile` (from entity attrs)              |

**Key implications**:

- The config panel's profile dropdown only switches which schedule data is displayed. When the user selects a different profile, the panel calls `setClimateActiveProfile` to also activate it on the device, then reloads the schedule data.
- The config panel does **not** have access to the device's active profile (no entity attributes available), so it cannot display which profile is currently active on the device.
- The climate schedule card has full access to both concepts via entity attributes and can distinguish between "displayed profile" and "device active profile".

## Release & Deployment

### Repository Architecture

This monorepo is the **single source of truth** for frontend development. Two standalone repositories serve as HACS distribution channels, and the config panel is deployed directly to the integration:

```
homematicip-local-frontend (this repo)
        │
        │  scripts/deploy.sh
        │
        ├──→ homematicip_local_climate_schedule_card  (HACS distribution)
        ├──→ homematicip_local_schedule_card           (HACS distribution)
        └──→ homematicip_local/frontend/               (integration config panel)
```

The standalone repos contain **only** the built `.js` file, HACS metadata, and documentation. The config panel is deployed as a single `.js` file into the integration's `frontend/` directory.

### Deployment Scripts

**`scripts/deploy.sh <climate-schedule-card|schedule-card|config-panel>`**

Copies the built artifact to the target repo. For card packages, also syncs the version from the monorepo's package.json. For config-panel, copies to the integration's `frontend/` subdirectory.

**`scripts/release.sh <climate-schedule-card|schedule-card|config-panel> [--dry-run]`**

Full release workflow:

1. Runs `npm run validate` (lint, type-check, test, build) — same as `make validate`
2. Copies built `.js` to standalone repo
3. Syncs version in standalone repo's `package.json`
4. Creates `Release <version>` commit in standalone repo
5. Tags standalone repo with `<version>` and monorepo with `<card>-v<version>`

### Release Commands

Deploy targets build their artifact first — no separate `make build` needed.

| Command                                         | Description                                            |
| ----------------------------------------------- | ------------------------------------------------------ |
| `make deploy`                                   | Deploy config panel + all-cards bundle to integration  |
| `make deploy-config-panel`                      | Deploy config panel only                               |
| `make deploy-status-card`                       | Deploy the all-cards bundle only                       |
| `make release-config-panel`                     | Full release: validate → build → deploy → commit → tag |
| `make release-status-card`                      | Full release for the all-cards bundle                  |
| `make release-climate`                          | Full release for the climate schedule card             |
| `make release-schedule`                         | Full release for the schedule card                     |
| `make release-<pkg>-dry`                        | Dry-run (preview without changes)                      |
| `make version-<pkg> BUMP=<patch\|minor\|major>` | Bump version (default `BUMP=patch`)                    |
| `make versions`                                 | Show the current version of every package              |

The climate and schedule cards have no own deploy targets — both ship inside the
combined all-cards bundle covered by `make deploy` / `make deploy-status-card`.

### Release Workflow (Step-by-Step)

```bash
# 1. Bump version in monorepo
make version-climate BUMP=minor       # e.g., 0.10.0 → 0.11.0

# 2. Commit version bump
git add -A && git commit -m "Bump climate-schedule-card to 0.11.0"

# 3. Preview, then run full release (includes validation)
make release-climate-dry
make release-climate

# 4. Push monorepo tag → triggers GitHub release with artifact
git push origin climate-v0.11.0

# 5. Push standalone repo → triggers HACS release
cd ../homematicip_local_climate_schedule_card
git push origin main --tags
```

### Tag Convention

| Tag Pattern       | Repository            | Purpose                          |
| ----------------- | --------------------- | -------------------------------- |
| `climate-v0.11.0` | Monorepo              | Triggers monorepo GitHub release |
| `0.11.0`          | Standalone (climate)  | Triggers HACS release            |
| `schedule-v0.2.0` | Monorepo              | Triggers monorepo GitHub release |
| `0.2.0`           | Standalone (schedule) | Triggers HACS release            |

### CI/CD Workflows

| Workflow | File                            | Trigger                           | Steps                                   |
| -------- | ------------------------------- | --------------------------------- | --------------------------------------- |
| CI       | `.github/workflows/ci.yml`      | Push/PR to `main`                 | lint → type-check → test → build        |
| Release  | `.github/workflows/release.yml` | Tag `climate-v*` or `schedule-v*` | install → build → test → GitHub release |

### Standalone Repo Structure

After deployment, each standalone repo contains:

```
homematicip_local_climate_schedule_card/
├── .github/workflows/
│   ├── release.yml             # Creates GitHub release on tag
│   └── validate.yml            # HACS structure validation
├── homematicip-local-climate-schedule-card.js  ← from monorepo build
├── package.json                # Version metadata only (no scripts/deps)
├── hacs.json                   # HACS registration
├── CHANGELOG.md                # Release history
├── README.md                   # User documentation
├── info.md                     # HACS info page
├── LICENSE
└── icon.png / logo.png         # HACS branding
```

## Related Projects

- [HomematicIP Local Integration](https://github.com/SukramJ/homematicip_local) - Home Assistant custom integration
- [aiohomematic](https://github.com/SukramJ/aiohomematic) - Python library for Homematic communication
- [homematicip_local_climate_schedule_card](https://github.com/SukramJ/homematicip_local_climate_schedule_card) - HACS distribution (climate card)
- [homematicip_local_schedule_card](https://github.com/SukramJ/homematicip_local_schedule_card) - HACS distribution (schedule card)

## Which model does which work

Set by the owner for the go-fabric family on 2026-10-10 (go-fabric's
`CLAUDE.md`); the review split of 2026-11-08 (go-fabric #456) likewise.
Adopted here on 2026-11-08; re-cut by the owner on 2026-11-15, mirrored from
go-fabric #529 and openccu-loom #1108 (in the owner's words: "Wichtig ist,
dass die Qualität hoch ist, aber Fable gezielt für die Dinge eingesetzt
wird, die es wirklich besser kann"). The bar is unchanged: a statement about
Home Assistant frontend or integration behaviour that lands in this repo is
cited later as fact — a comment that names a caller or a consumer, a
docstring that states what the other side does, a `CHANGELOG.md` line — so
it comes from the strongest model. But the strongest model does only the
part that needs it: reading the reference and judging. The writing, the
mechanics and the code review are Opus. The agents in
[Sub-Agent Delegation](#sub-agent-delegation) carry a default model each;
the rows below decide when a call overrides it (`model:` on the Agent
tool). Implementation defaults to Opus.

| Work | Model |
| --- | --- |
| **Coordination** of a slice: starting agents, integrating, guards, pull requests, status | **Opus**, in a fresh session per slice (the state is in the memory, never in a long context) |
| **Planning and decisions:** the slice plan; the decision briefs behind a question to the owner; *which* guard gets built and its bite line; the verdict where the Home Assistant frontend and the integration's `websocket_api.py` contradict each other | **Fable**, as a targeted agent |
| **Reading the reference and judging:** what the Home Assistant frontend at the tag in [HA Component Compatibility](#ha-component-compatibility) and the integration's `websocket_api.py` do, and what this repo's own wiring does (who calls, who consumes) — for `CHANGELOG.md`, the HA Component Compatibility section of `CLAUDE.md` and every comment that names a Home Assistant frontend component, a Home Assistant version gate or an integration WebSocket payload; the adversarial read of the `hunt` agent | **Fable** gives the verdict with the lines as a short fact note; **Opus** writes the entry or the comment in the file's form; **Fable** reads the finished text once against its note. Every reference statement comes from Fable |
| **Implementation**, also on the paths the next section keeps out of an agent's hands (the panel API types, `packages/panel-api/src/types.ts`, that mirror the integration's WebSocket payloads; the deploy and release scripts, `scripts/deploy.sh` and `scripts/release.sh`, that write into other repositories; a Home Assistant version gate); tests; `CHANGELOG.md` and docs; rebases and merge conflicts | **Opus** (the `impl` default; also what fast mode runs on) — with the Fable read of the next row before it merges where it touches one of those paths or mirrors a reference |
| **Review** of a slice's pull request | **Opus** does the code review — correctness, concurrency, error paths, tests, the fixed report shape. **Fable** reads on top, bounded: behaviour against the Home Assistant frontend at the tag in [HA Component Compatibility](#ha-component-compatibility) and the integration's `websocket_api.py`, the paths of the row above, and every finding of high or medium severity for confirmation before it reaches an implementer |
| **Citations** | **Opus** checks every range (the file, the lines, the construct the sentence names). **Fable** reads every citation that is the reason for behaviour ("as the HA frontend does", "the integration sends"), every doubtful one and a sample of the rest |
| Work a test or generator checks immediately: `make format`, `make lint`, `make type-check`, a translation key in both catalogues; search and first reading of a tree whose result a stronger model or the owner reads again | **Sonnet** (the `guard` default; `impl` with `model: "sonnet"`) |
| Mechanical inventories whose answer is a list the caller can re-grep: which files reference X, which links are dead, which entries lack a counterpart | **Haiku** (`sweep` default) |

Sonnet never writes a claim about wiring, a Home Assistant frontend
component, a Home Assistant version gate or an integration WebSocket payload
into the repo. Opus does not either: it writes what Fable's fact note
states. Haiku returns lists, never verdicts. When in doubt whether a
statement is a reference fact, it is one.

---

## Sub-Agent Delegation

As go-fabric's and openccu-loom's rule (owner, 2026-10-10; re-cut
2026-11-15). The main conversation coordinates: integration, guards,
sub-agent steering, final verification, and push / pull request / tag.
Planning, contract and wire decisions and guard specifications come from
Fable (the planning row of
[Which model does which work](#which-model-does-which-work)) and reach the
coordinator as a plan or a fact note. It still does not own typing.

**Delegate what a gate can prove; keep what only a reader can accept.**
Delegate freely: table cases, fakes, scaffolding, fixture updates, doc and
link cleanups, version bumps across the changelog set, inventories and grep
sweeps. Never delegate to an agent: the panel API types, the deploy and release scripts, a Home Assistant version gate — those are implemented in the coordinating session, and the stop conditions of `impl` (`.claude/agents/impl.md`) keep them out; *which* guard gets
built is Fable's. Locating is delegable; reading is not.

| Agent | Default model | Use for |
|---|---|---|
| `impl` | Opus | scoped implementation with a stated acceptance command |
| `guard` | Sonnet | tests from a caller-written guard spec, plus the bite proof |
| `sweep` | Haiku | read-only inventories and grep sweeps, high fan-out |
| `hunt` | Fable | adversarial read-only defect hunt, ranked candidates |

Each default is one row of
[Which model does which work](#which-model-does-which-work); a call that
falls into another row passes `model:` on the Agent tool — `impl` with
`model: "sonnet"` for work a generator or formatter checks immediately.

**Size CPU-bound fan-out from the host, never from a constant** — the owner
works from a 4-core box and a 14-core box:

```sh
cores=$(nproc); agents=$(( (cores - 1) / share ))   # share = cores per agent
```

Check the 1-minute load first; if it is at or above the core count, run one
CPU-bound agent and queue the rest. Eight concurrent agents is a practical
ceiling whatever the core count. Every CPU-bound agent must **pin** its share
in the command it runs (`vitest run --maxWorkers=<share>`) — handing out a number without
pinning it changes nothing. Read-only agents cost no core worth counting;
6–8 is a practical ceiling there.

Two hard rules: **no sub-agent runs the full gate (`make validate` (lint, type-check, test, build)) or a
repo-wide lint** — the full gate runs once, in the main conversation, at the
end of the slice — and **no two writing agents in the same package**
(disjoint file sets, or `isolation: "worktree"`).

Every brief carries five things: the files and public surface plus one style
reference; the acceptance command the agent runs itself; the invariants it
touches; **stop conditions** (new dependency, API or wire change, credential
handling, an ADR-shaped decision — a stop is a successful outcome); and a
report format ≤ 250 words, large artefacts to the scratchpad as a path.

**A report is a claim.** Read the diff, run the gate yourself. For `guard`,
the acceptance artefact is not a green test but the **bite proof**: the named
production line removed, the test observed red with its message, the line
restored, green again.

---

## Token use

Set by the owner on 2026-10-14 ("Wichtig ist mir eine effiziente Nutzung
der Token"), as go-fabric's rule of the same date. A slice costs on
the order of half a million to a million tokens per implementing agent
before the owner's review; the rules below are what keeps that from
doubling.

- **Read slices, not files.** `sed -n a,bp`, `grep -n` with a tight
  pattern and `head`; a whole file only when the task is the file. Never
  re-read what is already in context; cite the earlier read.
- **Delegate first reads.** A source tree's inventory (the Home Assistant frontend, homematicip_local, this repo)
  is a `sweep` or Sonnet read written to the scratchpad with `file:line`
  for every fact; the owner spot-checks the load-bearing lines and verifies
  every fact about Home Assistant frontend or integration behaviour before it enters a brief or
  `CHANGELOG.md` or the HA Component Compatibility section of `CLAUDE.md` — the agent's result is a map, never a citation.
- **Logs by their summary.** The gate (`make validate` (lint, type-check, test, build)) runs in the
  background with a summary file (one line per gate, `FAIL`/`ok` lines
  only); read the summary, and open a log only on failure, with `grep` for
  the failure markers and the error strings — never `cat`. The same for CI:
  the job log is fetched once to a file and grepped.
- **One turn, every independent call.** Reads, checks and background
  starts that do not depend on each other go out together; a wait is a
  `Monitor` or an `until` loop in the background, not polling by hand.
- **Short artefacts.** A brief names files, decisions and the acceptance
  command, not prose; a report follows the fixed shape of
  [Sub-Agent Delegation](#sub-agent-delegation) (≤ 250 words, large
  artefacts as a scratchpad path); status messages to the owner are short,
  outcome first, in German.
- **Skip what cannot have changed.** No regeneration for a comment change;
  no second gate run for a notes-only commit — say what was skipped and
  why.
- **Edit by script.** Several replacements in several files are one
  scripted call with asserted anchors, not a chain of interactive edits;
  a generated file (the built bundles under `dist/` and their deployed copies) is regenerated, never patched.
- **The strongest model for the part that needs it.** Set by the owner on
  2026-11-15. Fable reads references, judges and plans (the table in
  [Which model does which work](#which-model-does-which-work)); it does not
  coordinate, format, write prose or run mechanics. A Fable agent's brief is
  bounded: the lines to read, the question to answer, a fact note back.
- **Few turns in a long session.** A coordinator waits for several agents
  at once and integrates them together; a status message carries new
  information or is not sent; a slice starts in a fresh session.
- **The assistant says when to clear the context.** Set by the owner on
  2026-11-15. It does not wait to be asked: it proposes a fresh session
  when a slice or a pull request is merged; when the context has been
  summarised once and the work that remains is of another kind; or when
  what it still needs fits in a short hand-over and the turns are mostly
  waiting for agents or pipelines. It does NOT propose one while agents of
  the session are running or a decision of the owner is open. The proposal
  comes with the hand-over already written — the state, the open points
  with where each goes, the next step, the lessons — into the memory file
  (never only into the chat), and with the exact way to go on: `/clear`,
  the model to switch to (`/model`), and the first message to send, which
  names the files to read.
- **The pipeline's guards before the pull request, not after.** The local
  guard set is `make ci`, which runs what `.github/workflows/ci.yml` runs
  (`npm ci`, `npm run lint`, `npm run type-check`, `npm test`,
  `npm run build`). A red pipeline costs a round of coordinator turns.
- **Agents read what the brief names.** An implementing agent gets the
  file list and the pinned sources in the brief, reads those, and reports
  in the fixed shape; it does not survey the tree. One agent per brief;
  two agents only on disjoint paths, at most one Opus agent at a time.
- **Push, pull request and tag are the session's own calls.** An
  implementing agent works locally — branch, commits, guards — and
  reports; the owner's session reads the diff, runs the gate, pushes,
  opens the pull request and tags the merge commit; the owner merges. A
  delegated push, pull request or tag is refused by the auto-mode
  classifier ("Create Public Surface", 2026-11-07), and the review in
  [Which model does which work](#which-model-does-which-work) sits
  between the agent's report and the push anyway.

---

## Development Rules

These rules govern how AI assistants must approach all code changes in this project:

1. **Describe before coding** — Before writing any code, describe your approach and wait for approval.
2. **Clarify ambiguity** — If requirements are ambiguous, ask clarifying questions before writing any code.
3. **Suggest edge cases** — After finishing any code change, list edge cases and suggest test cases to cover them.
4. **Test-first bug fixes** — When fixing a bug, start by writing a test that reproduces it, then fix it until the test passes.
5. **Learn from corrections** — Every time you are corrected, reflect on what went wrong and describe a plan to avoid the same mistake in the future.

## Notes for AI Assistants

1. **Always run `make validate`** before suggesting code changes
2. **Build order matters**: `schedule-core` → `schedule-ui` → card/panel packages
3. **Two test runners**: `schedule-core` on Jest, every Lit package on Vitest — a new `*.test.ts` outside `schedule-core` belongs to Vitest and gets its `hass` from `createHass()`, never from a module mock
4. **Import from `@hmip/schedule-core`** for logic/types, **`@hmip/schedule-ui`** for UI components — never use relative paths to other package source
5. **Both EN and DE translations required** for all user-facing strings
6. **Two schedule models exist**: climate (time-slot based) and device (event-based) - don't confuse them
7. **Two adapter types exist**: service (HACS cards) and WebSocket (config panel)
8. **Rollup bundles everything** - no external dependencies in card output files
9. **Standalone repos and integration frontend are deployment-only** - never edit source code there, always work in this monorepo
10. **Use `make release-<card>-dry`** to preview a release before executing it
11. **Schedule UI components are shared** - changes to `schedule-ui` affect both cards and the config panel
12. **Components use events, not API calls** - `schedule-ui` components dispatch CustomEvents; consumers handle API communication
13. **Two distinct profile concepts** for climate schedules — "current schedule profile" (display only) vs "device active profile" (physical device setting). See [Profile Concepts](#climate-schedule-profile-concepts). Don't confuse them.
14. **`ha-select` uses `.options` property** (HA 2026.3.0+) — `ha-list-item` children no longer work. Use `.options` array of `{ value, label }` objects, `@selected` event with `e.detail.value`, and `@closed` with `e.stopPropagation()` to prevent dialog closing. See [HA Component Compatibility](#ha-component-compatibility).
15. **`ha-dialog` action slots removed** (HA 2026.3.0+) — `slot="primaryAction"`/`slot="secondaryAction"` no longer work. Place buttons inside dialog content. `scrimClickAction`/`escapeKeyAction` attributes are ignored.
16. **No `--mdc-*` CSS variables** (HA 2026.3.0+) — All Material Design Component CSS properties were removed. Use `--ha-*` equivalents. See [CSS Variable Migration](#css-variable-migration-ha-202630).
17. **`ha-textfield` removed** (HA 2026.5+) — Deprecated in 2026.4, removed in 2026.5. Use `ha-input` instead. Also: `search-input` → `ha-input-search`, `ha-multi-textfield` → `ha-input-multi`.
18. **`ha-switch` / `ha-checkbox` migrated to webawesome** (HA 2026.5+) — Standard properties (`.checked`, `.disabled`, `@change`) still work. All `--mdc-switch-*` / `--mdc-checkbox-*` and legacy `--switch-*-color` tokens were removed; use `--ha-switch-*` / `--ha-checkbox-*` instead. `ha-textarea` also migrated (set `resize="auto"` for auto-grow).
19. **`ha-fab` removed** (HA 2026.5+) — Use `ha-button` and position it from the parent component.
20. **Box-shadow tokens renamed** (HA 2026.5+) — `--ha-color-shadow-light` (and siblings) removed; use `--ha-box-shadow-s`, `--ha-box-shadow-m`, `--ha-box-shadow-l`. New surface tokens: `--ha-color-surface-default` / `-low` / `-lower` (each with `-inverted` variant).
21. **`ha-radio` removed** (HA 2026.6+) — Use `ha-radio-group` with `ha-radio-option` children; no `ha-formfield` wrapper needed. Selection via `@value-changed` (string values). For purely decorative radio indicators inside custom click-handling containers, `<ha-icon icon="mdi:radiobox-marked|mdi:radiobox-blank">` is simpler. Also: `ha-top-app-bar` removed, `--mdc-drawer-width` → `--ha-sidebar-width`, `--mdc-top-app-bar-width` → `--ha-top-app-bar-width`. See [`ha-radio` removed](#ha-radio-removed-ha-20266).
22. **Firefox custom element registry bug** — Firefox replaces the `customElements` object between ES module eval and later execution. All cards are bundled into a single `all-cards.ts` entry point with a save & re-register recovery mechanism. See [Firefox Custom Element Registry Bug](#firefox-custom-element-registry-bug). Never split cards back into separate bundles.
23. **Size tokens are short names** (HA 2026.7+) — `ha-button` takes `xs|s|m|l|xl`, `ha-button-toggle-group` and `ha-slider` take `s|m`. The old `small|medium|large` values are gone. We currently set no `size` on any of them; if you add one, use the short names. `ha-circular-progress` is unaffected and keeps `size="small"`.
24. **HA frontend internals cannot be imported** — Mixins, contexts and utils (`DirtyStateProviderMixin`, `PreventUnsavedMixin`, `isNavigationClick`, …) live in the HA frontend's TypeScript sources; the `home-assistant-frontend` npm package ships only built assets. Custom elements are usable by tag name, everything else must be ported. See [Unsaved-changes guard](#unsaved-changes-guard).
25. **Feature-detect HA components newer than the minimum** (currently HA 2026.3) — An unknown custom element renders as an empty inline element, so a missing component means a silently blank view, not an error. Gate it with `customElements.get("<tag>")` and keep a fallback. See [`ha-list-virtualized`](#ha-list-virtualized-ha-20267).
26. **Do not write `window.isDirtyState`** (HA 2026.8+) — It looks like a global a custom panel could publish to, but it is an aggregate HA owns. `DirtyStateProviderMixin` recomputes it from `connectedDirtyStateProviders`, a Map module-local to HA's bundle that a separate bundle cannot join, and overwrites the global on every provider connect/update/disconnect. `dialog-box` is one such provider, so `showConfirmationDialog` — what `UnsavedGuard.promptDiscard` opens — clears anything we wrote at exactly the moment it would matter. Writing `false` is worse still: it would clear a genuinely dirty HA provider. `UnsavedGuard` stays self-contained until HA exposes a registration API.

## Firefox Custom Element Registry Bug

### Problem

Firefox replaces the `customElements` registry object between ES module evaluation and later execution contexts (e.g., `setTimeout`, HA rendering pipeline). Elements registered via `customElements.define()` during module evaluation are correctly stored in the registry at that time, but by the time HA's `hui-card` tries to instantiate them, a **different** `customElements` object exists — making all registered elements invisible. This causes cards to show "Configuration Error" in Firefox while working fine in Chrome, Safari, and Opera.

**Root cause**: When HA loads extra JS modules via `import()` (from `add_extra_js_url`), Firefox may evaluate the module in one registry context but render cards in another. The exact trigger appears to be related to how Firefox handles dynamic `import()` for ES modules registered as extra frontend resources.

### Fix: Save & Re-Register Pattern

Implemented in `packages/status-card/src/all-cards.ts`:

1. **Save phase** (module evaluation time): Immediately after all card imports, save each element's class constructor via `customElements.get(tag)` into a `Map<string, CustomElementConstructor>`. At this point the elements ARE in the registry.

2. **Recovery phase** (setTimeout 100ms–5000ms): Check the current `customElements.get(tag)` — if elements are missing, re-register them using the saved constructors. First tries direct `define(tag, ctor)`, falls back to `class extends ctor {}` (transparent subclass) if the constructor's internal `[[CustomElementDefinition]]` slot rejects reuse.

3. **Error card recovery**: After re-registration, walk the DOM (including shadow roots) to find `hui-card` elements showing `hui-error-card`, and force reload via `hui-card._loadElement()`.

### Key Implementation Details

- The combined bundle (`all-cards.ts`) imports all 5 cards + editors from **source** (not pre-built files) so Rollup compiles everything with a single Lit instance
- Recovery runs at 100ms, 500ms, 1500ms, 3000ms, and 5000ms to catch various timing scenarios
- Only re-registers our own card types (checked against `OUR_CARD_TYPES` set)
- Silent in Chrome/Safari/Opera where no re-registration is needed (logs only appear when recovery actually fires)
- Terser minification works with this fix enabled

### Files Involved

| File                                     | Role                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `packages/status-card/src/all-cards.ts`  | Combined entry point with save & re-register logic                       |
| `packages/status-card/rollup.config.mjs` | Rollup config, bundles all cards into single ES module                   |
| `packages/status-card/tsconfig.json`     | Includes source files from sibling card packages                         |
| Integration `panel.py`                   | Registers single `homematicip-local-all-cards.js` via `add_extra_js_url` |

## HA Component Compatibility

### `ha-select` (HA 2026.3.0+ / frontend tag `20260302.0`)

Home Assistant 2026.3.0 rewrote `ha-select` from `mwc-select` (Material Web Components) to `ha-dropdown` (webawesome). **`ha-list-item` children are no longer recognized.**

**Required API**:

```typescript
<ha-select
  .label=${"Label"}
  .value=${currentValue}
  .disabled=${isDisabled}
  .options=${items.map((item) => ({
    value: item.id,
    label: item.name,
  }))}
  @selected=${(e: CustomEvent) => {
    e.stopPropagation();
    const value = e.detail.value; // string | undefined
    if (!value) return;
    // handle selection
  }}
  @closed=${(e: Event) => e.stopPropagation()}
></ha-select>
```

**Key points**:

- `.options`: Array of `{ value: string, label: string, secondary?: string, iconPath?: string, disabled?: boolean }`
- `@selected`: Fires with `e.detail.value` (string or undefined)
- `@closed`: Must call `e.stopPropagation()` to prevent parent `ha-dialog` from closing
- No `ha-list-item` children — the component renders its own dropdown items internally

### `ha-dialog` (HA 2026.3.0+)

Home Assistant 2026.3.0 rewrote `ha-dialog` from `mwc-dialog` to webawesome. **Slot-based action buttons and mwc-specific attributes no longer work.**

**Breaking changes**:

- `slot="primaryAction"` / `slot="secondaryAction"` — no longer rendered. Place action buttons inside the dialog content instead (e.g., in an `.editor-footer` div).
- `scrimClickAction` / `escapeKeyAction` attributes — ignored. The `@closed` event handler is sufficient for cleanup.
- `dialogAction` attribute — ignored.
- `.heading` property — still works but may change in future versions.

### CSS Variable Migration (HA 2026.3.0+)

All `--mdc-*` (Material Design Components) CSS custom properties were removed when HA switched to webawesome. Use the following replacements:

| Old (`--mdc-*`)                     | New                          | Context                |
| ----------------------------------- | ---------------------------- | ---------------------- |
| `--mdc-dialog-max-width`            | `--ha-dialog-max-width`      | `ha-dialog`            |
| `--mdc-dialog-max-height`           | `--ha-dialog-max-height`     | `ha-dialog`            |
| `--mdc-icon-button-size`            | `--ha-icon-button-size`      | `ha-icon-button`       |
| `--mdc-icon-size` (in icon-button)  | `--ha-icon-button-icon-size` | `ha-icon-button`       |
| `--mdc-icon-size` (standalone icon) | `--ha-icon-display-size`     | `ha-icon`              |
| `--mdc-theme-primary` (button)      | `--ha-button-color`          | `ha-button`            |
| `--mdc-theme-primary` (progress)    | `color`                      | `ha-circular-progress` |
| `--mdc-typography-button-font-size` | `font-size`                  | Direct CSS             |

### `ha-textfield` → `ha-input` (HA 2026.4+)

`ha-textfield` (Material Design based) is deprecated in HA 2026.4 and **will be removed in 2026.5**. Use `ha-input` instead.

| Old                      | New               |
| ------------------------ | ----------------- |
| `ha-textfield`           | `ha-input`        |
| `ha-outlined-text-field` | `ha-input`        |
| `search-input`           | `ha-input-search` |
| `ha-multi-textfield`     | `ha-input-multi`  |

### `ha-switch` / `ha-checkbox` / `ha-textarea` → webawesome (HA 2026.5+)

These components were migrated to webawesome. Standard property/event API stays the same — our usage (`.checked`, `.disabled`, `@change`) keeps working. The breaking change is **all MDC and legacy color tokens were removed**.

| Old token (removed)               | New token                              | Component     |
| --------------------------------- | -------------------------------------- | ------------- |
| `--mdc-switch-*`                  | `--ha-switch-*`                        | `ha-switch`   |
| `--switch-checked-track-color`    | `--ha-switch-checked-background-color` | `ha-switch`   |
| `--switch-unchecked-button-color` | `--ha-switch-*` (see HA source)        | `ha-switch`   |
| `--mdc-checkbox-*`                | `--ha-checkbox-*`                      | `ha-checkbox` |
| `--mdc-text-field-*` (textarea)   | webawesome tokens                      | `ha-textarea` |

New tokens include `--ha-switch-size`, `--ha-switch-thumb-size`, `--ha-checkbox-size`, `--ha-checkbox-border-color`, `--ha-checkbox-checked-background-color`, `--ha-checkbox-border-radius`. For `ha-textarea`, set `resize="auto"` for auto-grow behavior.

### `ha-fab` removed (HA 2026.5+)

`ha-fab` was removed entirely. Use `ha-button` instead and apply position styling (fixed/absolute) from the parent component, since the FAB-specific positioning was always parent-controlled anyway.

### Box-shadow & surface color tokens (HA 2026.5+)

Old shadow tokens like `--ha-color-shadow-light` were removed. Use the new size-based scale:

| Old (removed)             | New                 |
| ------------------------- | ------------------- |
| `--ha-color-shadow-light` | `--ha-box-shadow-s` |
| (medium shadow tokens)    | `--ha-box-shadow-m` |
| (large shadow tokens)     | `--ha-box-shadow-l` |

New surface color tokens: `--ha-color-surface-default`, `--ha-color-surface-low`, `--ha-color-surface-lower` (each with `-inverted` variants).

### `ha-progress-bar` (new, HA 2026.5+)

Replaces `mwc-progress-bar`. Fully themeable via `--ha-progress-bar-indicator-color`, `--ha-progress-bar-track-height`, `--ha-progress-bar-border-radius`. Not currently used in this project (we use `ha-circular-progress`).

### `ha-radio` removed (HA 2026.6+)

`ha-radio` was removed entirely. Use the webawesome-based `ha-radio-group` with `ha-radio-option` children. No `ha-formfield` wrapper is required anymore — the radio option renders its own label.

**Required API**:

```typescript
<ha-radio-group
  .value=${String(currentValue)}
  .disabled=${isDisabled}
  @value-changed=${(e: CustomEvent) => {
    const value = e.detail.value; // string
    // handle selection
  }}
>
  ${options.map(
    (opt, i) => html`
      <ha-radio-option .value=${String(i)}>${opt.label}</ha-radio-option>
    `,
  )}
</ha-radio-group>
```

**Notes**:

- `ha-radio-group` manages selection state and dispatches `value-changed`.
- Values are strings — convert numeric keys explicitly.
- For purely decorative radio indicators inside custom click-handling containers (e.g. card-style row pickers), replacing `ha-radio` with `<ha-icon icon="mdi:radiobox-marked">` / `mdi:radiobox-blank` is simpler than restructuring into a real radio group.

### Other HA 2026.6 changes (not used in this project)

- **`ha-top-app-bar` removed**; `ha-top-app-bar-fixed`, `ha-two-pane-top-app-bar-fixed`, `ha-header-bar` rewritten to native Lit (API unchanged).
- **`ha-drawer`** migrated to webawesome drawer (API mostly unchanged).
- CSS variables renamed: `--mdc-drawer-width` → `--ha-sidebar-width`, `--mdc-top-app-bar-width` → `--ha-top-app-bar-width`.
- New `@consumeLocalize` decorator for components needing only the `localize` function.

### Size attributes (HA 2026.7+)

Three components switched from descriptive to Web Awesome short size names. The old values are no longer recognized:

| Component                | Old                    | New               |
| ------------------------ | ---------------------- | ----------------- |
| `ha-button`              | `small\|medium\|large` | `xs\|s\|m\|l\|xl` |
| `ha-button-toggle-group` | `small\|medium\|large` | `s\|m`            |
| `ha-slider`              | `small\|medium\|large` | `s\|m`            |

We set no `size` on any of these today. `ha-circular-progress` is **not** part of this change and keeps `size="small"` (used in `form-parameter.ts`).

### `ha-list-virtualized` (HA 2026.7+)

Virtualized list that renders only the visible rows. Used by the config panel's device list for large installations.

```typescript
<ha-list-virtualized
  .rows=${rows}              // { id: string; interactive?: boolean; disabled?: boolean; ... }[]
  .rowRenderer=${this._rowRenderer}   // (row, index) => TemplateResult
></ha-list-virtualized>
```

**Three constraints that shape how we use it** (`views/device-list.ts`):

1. **Feature-detected.** It does not exist before 2026.7, and an unknown element renders as an empty inline element — the device list would be silently blank. `_canVirtualize` checks `customElements.get("ha-list-virtualized")` and falls back to the plain grouped list. Our minimum stays HA 2026.3.
2. **Rows live in the virtualizer's shadow root**, so the list's own styles do not reach them. Every row type is therefore its own element carrying its own styles, used by both render paths: `<hm-device-row>` (`components/device-row.ts`) and `<hm-interface-header>` (`components/interface-header.ts`). A rule like `.interface-header` in the list's own stylesheet is dead code — it silently never applies in the virtualized mode. Row events need `composed: true` to escape.
3. **It needs a bounded height** and scrolls its own container, so page-level scrolling and `position: sticky` interface headers do not work in this mode. We only virtualize above `VIRTUALIZE_THRESHOLD` (100 devices), where the trade is worth it.

### Unsaved-changes guard

HA 2026.7 added `DirtyStateProviderMixin` and `PreventUnsavedMixin`, but they are TypeScript sources inside the HA frontend — the `home-assistant-frontend` npm package ships only built assets, so **they cannot be imported** by our bundles.

`src/unsaved-guard.ts` therefore ports the behaviour as a Lit `ReactiveController`. While the host reports `isDirty()`, it registers a capture-phase `click` listener plus `beforeunload`. `isNavigationClick()` (ported from HA, originally polymer/pwa-helpers) calls `preventDefault()` on in-app navigation clicks, which is what makes HA's own router skip the click; on discard, the listeners are removed and the original click is replayed on its target.

Used by `channel-config.ts` and `link-config.ts`:

```typescript
private _unsavedGuard = new UnsavedGuard(this, {
  isDirty: () => this._isDirty,
  promptDiscard: () => this._promptDiscard(),
});
```

This covers the HA sidebar and browser reload/close. A view's own back button is not covered — it calls `_promptDiscard()` itself.

### Quick Command Reference

```bash
# Development
make help                  # List all targets
make validate              # Full validation (before committing)
make test                  # Run all tests
make build                 # Build all packages
make lint-fix              # Auto-fix lint issues
make format                # Auto-format code

# Deployment
make deploy                # Deploy config panel + all-cards bundle to integration
make deploy-config-panel   # Deploy config panel only
make deploy-status-card    # Deploy the all-cards bundle only
make release-config-panel  # Build, validate, deploy config panel
make release-status-card   # Full release for the all-cards bundle
make version-climate BUMP=minor  # Bump climate card version
```
