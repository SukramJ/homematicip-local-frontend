# Changelog

All notable changes to the HomematicIP Local Frontend monorepo.

This project does not cut a version tag per change, so entries are grouped by **date** (newest first) rather than by released version. The initial `1.0.0` baseline is retained at the end. Routine dependency bumps and CI/chore changes are omitted. Contributions from people other than the maintainer are credited with their GitHub handle next to the PR number.

## 2027-01-01

### Config panel — imports, profiles and saving

- Saving a channel writes exactly the values the confirmation lists.
- An import lists its values, or the number of entries and those that act on a lock or a user permission, and asks before it writes. Import files are limited to 1 MiB. A heating schedule is checked and written week by week.
- Testing a link profile asks first, because it changes the device.
- Names with quotes or special characters appear unchanged in dialogs.
- Switching the CCU no longer mixes the rows and actions of two entries. Going back in the browser asks about unsaved changes.
- A missing right is named as such.

### Cards

- **Climate schedule card**: it shows and writes the profile its data belongs to, also when the thermostat switches the profile meanwhile.
- **Schedule cards**: an import asks before it replaces a schedule or a profile.
- **Status cards**: they show an error and the time of the last update when their data is old, count all devices with a problem, poll every five seconds at most, and ask before a message is acknowledged.

### Release and deploy

- A release needs a tag on `main` that matches the version. The build runs without write access.
- `scripts/deploy.sh` records the commit and the SHA-256 of a deployed bundle in `sources.json` next to it, and refuses uncommitted changes.

## 2026-12-30

### Config panel — device firmware files

A new tab "Device Firmware" lists the firmware files a CCU stores, uploads and deletes them, shows their changelogs, and searches eQ-3 for newer firmware and has it stored on the CCU. It appears for administrators when the integration reports `firmware_files` for the entry, which it does for openccu-loom 0.127.0 or newer; the rest of the CCU dashboard stays with the direct CCU connection.

## 2026-12-28

### Config panel and cards — error messages instead of "[object Object]"

When Home Assistant refused a command, the panel and the cards showed `[object Object]` instead of the reason: Home Assistant answers with a plain `{code, message}` object, not with an `Error`. They now show its message. The same goes for openccu-loom's device editor in the panel, which gets every refusal as an `Error` (homematicip_local#1506). With that, the schedule cards' hint about missing permissions also appears when Home Assistant answers `unauthorized`.

## 2026-12-18

### Schedule editors — time fields work on a touchscreen in Firefox

In desktop Firefox the time fields of both schedule editors (start and end of a climate period, the fixed time of a device event) were native `<input type="time">` controls. Firefox draws them as hour and minute segments; up to Firefox 153 (also the current ESR) it has no picker for them (154 added one), and the reported touchscreen kiosk, Firefox version not stated, got neither a picker nor the on-screen keyboard on a tap (#142). Both editors now use one shared field, `<hmip-time-input>`: in desktop Firefox it is a text field that requests a numeric on-screen keyboard (`inputmode="numeric"`) and takes `7:30`, `7.30`, `730` or `0730` and shows `07:30`; an entry that is no time stays in the field, which is marked invalid, and Apply (climate period) or Save (device event) is blocked with an error message until it is corrected, so the previous time is never saved silently. The end of a climate period also takes `24:00`. Chrome, Safari, Firefox for Android and the Home Assistant apps keep the native time control. Values and events of the editors are unchanged.

### Device schedules — factor 31 below hours is accepted

The CCU declares the duration and ramp-time factor as 0..31, and its weekly-program editor accepts 31 at every time base; only 31 hours is "Dauerhaft". The schedule editor here capped every unit at 30, so `31s`, `31min` or `3100ms` — values the CCU's own editor writes — failed validation. Seconds, minutes and milliseconds now go to 31 (3100 ms); hours stay at 30. This needs an integration with aiohomematic 2026.12.10 or the openccu-loom daemon release after 0.120.0, which read and write such a value; older ones reject it on save.

## 2026-12-17

### Device schedules — "Dauerhaft" works again

A switch point set to "Dauerhaft" in the CCU comes back from the integration as `duration: "permanent"` (homematicip_local 2.14.0 with aiohomematic 2026.12.9; the openccu-loom daemon has sent it that way since v0.72.0). The editor did not know that word: such an entry could not be saved ("Invalid duration format"), the "Dauerhaft" checkbox showed it unchecked as `0 s`, and the list printed the raw word. The checkbox itself wrote `duration: null`, which means "leave the device's duration alone", so ticking it never made a switch point permanent. The editor now reads and writes `"permanent"`, the list shows it as "Dauerhaft", and `null` shows as "-". A ramp time the device holds as `"permanent"` (the CCU offers no such option for ramp times, but a device can carry it) is kept as it is and labelled "Dauerhaft" until a time is entered.

## 2026-12-16

### Config panel — Backend features on the Integration tab

The Integration tab gets a "Backend features" card: which system the entry talks to (CCU, OpenCCU, OpenCCU HA app, CCU-Jack, Homegear, OpenCCU Lite), on which connection (direct or via openccu-loom), how many catalog features are available and how many of those are pushed or polled. "Show all features" opens a page with every feature, grouped as in the catalog: its state on this system, push or poll (with the poll interval), and for a missing feature the reason and what would unlock it — an integration option by its name in the options dialog, the other connection, or the systems that offer it. Next to the own state the page shows the catalog cells of the own system for both connections, the own column highlighted; "Compare all systems" adds every system. On a phone only the own state is shown. The data comes from `homematicip_local/integration/get_feature_overview` (homematicip_local #1459), the same shape on a direct and on a loom entry; when the command is missing the card stays hidden.

### Panel API — `getFeatureOverview`

`getFeatureOverview(hass, entryId)` and the `FeatureOverview` types (`FeatureState`, `FeatureUnlock`, `FeatureCatalog`, …) mirror `FeatureOverview.as_dict()` of aiohomematic and openccu-loom-client, catalog included.

## 2026-11-29

### Panel API — Functions for removed integration commands dropped

`getHubData`, `panelReloadDeviceConfig`, `getParamset` and `getLinkParamset` (and the `HubData` type) are gone: no view or card called them, and homematicip_local removes the WebSocket commands they sent (`ccu/get_hub_data`, `ccu/reload_device_config`, `config/get_paramset`, `config/get_link_paramset`; homematicip_local #1377). `reloadDeviceConfig` (`config/reload_device_config`), used by the schedule cards and the device schedule view, stays.

### Config panel — Link profiles and new direct links in the openccu-loom device editor

On a loom entry, opening a direct link's profile or adding a link from the device's links tab landed on that tab with a note that these pages are edited in the openccu-loom UI. From openccu-loom 0.111.0 on, the device editor ships both pages (openccu-loom #1192): the panel now opens a link's profile page and the link wizard inside the editor, and keeps the page in its address (`sender` / `receiver`, `wizard`), so a reload or a shared link returns to it. Leaving the page — Create or Cancel in the wizard, the way back to the links — returns to the device. With an older daemon the panel keeps the previous behaviour and its note now names the version that brings the pages.

### Config panel — Live updates in the openccu-loom device editor

The device editor on a loom entry showed what it loaded and what its own saves returned; a value changed on the device or by another client appeared only after reopening it. The panel now hands the editor the daemon's event stream through `homematicip_local/loom/editor/subscribe` (homematicip_local #1377): each frame reaches the editor as the daemon sent it, and the editor updates values, availability and pending configuration as they change. When Home Assistant's connection drops and comes back, the panel subscribes again and tells the editor to reload, since the events of the gap are gone. If the stream cannot be opened, the editor keeps working without live updates.

## 2026-11-28

### Config panel — A reload hint after the openccu-loom editor was updated

A custom element cannot be defined twice on one page, so after a daemon update an open Home Assistant tab kept the old device editor until the page was reloaded, with nothing on screen to say so. The panel now remembers the module that defined the editor on the page; when the daemon serves a newer one, it shows "The device editor was updated" with a Reload button above the editor, which keeps working until then.

### Config panel — One breadcrumb on the openccu-loom device editor

On a loom entry the panel showed its own breadcrumb ("Devices › <address>") above the editor, whose own breadcrumb already names the device and links back to the list. The panel's breadcrumb is gone from that view; the editor's "Devices" link still leads to the panel's device list.

### Config panel — A loom entry is recognised when its permission check fails

The panel reads each entry's backend from `get_user_permissions`. When that call failed, the entry was kept with its backend unknown and got the panel's own device pages, even when it was an openccu-loom entry. The panel now asks the editor relay instead, which answers for loom entries only: a loom entry opens the daemon's editor (or is left out when its daemon has no editor), also when the relay reports that its daemon is unreachable, and any other entry keeps the panel's own pages as before. Tests now also cover switching between an aiohomematic entry and a loom entry in one session.

## 2026-11-27

### Config panel — openccu-loom entries open the daemon's device editor

Entries on the openccu-loom backend were left out of the entry picker, so a loom-only installation had no device configuration in Home Assistant. The panel now offers them again and, for a device of a loom entry, hosts the daemon's own device editor (the `<loom-device-editor>` web component, openccu-loom ADR 0089) instead of the Lit device views: configuration, channels, direct links, schedule and change log come from the daemon, so there is one implementation of each. The device list stays the panel's own.

The panel loads the component module from the URL `homematicip_local/loom/editor/manifest` names and hands it a transport that sends every call as `homematicip_local/loom/editor/request` (homematicip_local #1401); the daemon's status and body come back for every status, so a locked or rejected save shows in the editor. Language and dark mode follow Home Assistant. A loom entry is offered to admins only, since both relay commands are admin-only, and not when the daemon predates the editor. A link inside the editor to another device or tab is followed in the panel; the link profile page and the link wizard are not part of the component yet, so those links open the device's links tab with a notice. Live updates (`subscribe`) are not wired yet. Closes #128.

## 2026-11-19

### Climate schedule — The lowest temperature of the day is the base temperature

The simple week profile came back with the temperature that runs for the most minutes of a day as base temperature. With a comfort/setback profile whose comfort phase is the longer one, such as 06:00–20:00 at 21 °C over 19.5 °C, the card and the panel therefore showed the setback hours as coloured periods and the heating phase as the grey background, and the editor offered 21 °C as base temperature. The schedule on the device was correct. Reported in discussion #129.

The schedule views now take the lowest temperature of the day as base temperature and show every warmer stretch as a period. The simple format only represents the full day, so the schedule on the device stays the same; a saved day is written with the lowest temperature as base.

## 2026-11-14

### Config panel — Panel background follows the Home Assistant theme

The panel painted its own background with `--primary-background-color` on `:host`. Home Assistant 2026.11 introduced `--ha-panel-background` for panel backgrounds, and its frontend component notes ask custom panels to drop that host background ([Frontend component updates in 2026.11](https://contributors.home-assistant.io/blog/2026/10/28/frontend-component-updates-2026.11/)). The `:host` rule no longer sets a background.

## 2026-11-08

### Messages card — Service messages show the translated text

The service message list rendered `message_code`, the raw parameter name taken from the CCU alarm name, while the alarm list next to it and the CCU dashboard in the config panel already rendered `display_name`. For an HM-Sec-SCo sabotage the CCU names the alarm `AL-NEQ0632439:1.ERROR-7`, so the card read `ERROR-7` where the CCU shows "Sabotage". Reported in homematicip_local discussion #1356.

The card now renders `display_name` like the other two views. aiohomematic 2026.11.5 resolves the value the CCU appends to enum alarms against the trigger's value list and carries it in the new `value` and `value_text` fields of `ServiceMessage`, so the three views agree with the CCU WebUI.

## 2026-10-08

### Config panel — Signal quality shows RSSI Device and RSSI Peer

The signal quality table showed a single "RSSI" column filled from `rssi_device` only. Classic BidCos-RF devices often have no valid `RSSI_DEVICE` (the backend reports `-65535`, which aiohomematic maps to unknown) while `RSSI_PEER` is valid, so the column stayed at "—" although the device detail view showed a value. Reported as issue #111.

The table now has two sortable columns, "RSSI Device" and "RSSI Peer", filled from the `rssi_device` and `rssi_peer` fields the backend already sends. The two values measure different directions of the radio link, so they are shown side by side rather than one standing in for the other.

## 2026-08-23

### Climate schedule editor — Editing a second weekday no longer discards the first

Switching weekday tabs inside the climate schedule editor silently reverted every unsaved change: `_switchToWeekday` re-parsed the weekday from `scheduleData`, which is the stored schedule. Applying a temperature, moving to another day and coming back showed the old value again, and there was no way to tell it had happened. Reported as issue #95, where it read as a broken save button — with good reason: the inline row button and the footer button were both labelled "Save", so the one that only fills in a draft looked like the one that writes to the backend.

The editor now keeps a draft per weekday. Leaving a tab stashes what is on screen, including that day's undo history, and returning restores it. Editing several days in one dialog session — impossible before, since saving closed the dialog — is what the drafts are for, so `save-schedule` carries `{ days: SaveScheduleDay[] }` rather than a single weekday. The backend stores one weekday per call, so both consumers loop over `days` in order and let the first failure abort the rest, leaving the dialog open with the remaining changes in it.

A weekday counts as changed when `timeBlocksToSimpleWeekdayData()` of its current state differs from the same serialization taken when it was first shown. Comparing what would actually reach the backend, rather than the blocks, means an edit that lands back on the stored value clears its marker, and a split that was merged straight back never sets one. Changed tabs carry a dot and the footer button switches from "Save" to "Save all".

Closing with unsaved changes now asks first. Escape and a scrim click close `ha-dialog` outright — HA 2026.3 dropped `escapeKeyAction` and `scrimClickAction` — so by the time the editor hears about it the dialog is gone; `_dialogEpoch` keys the dialog and rebuilds it to bring the prompt back into view.

The inline button is now "Apply" / "Übernehmen" in both languages, leaving "Save" to mean the one thing it should.

Affects the config panel and the climate schedule card alike, since both render the shared `<hmip-schedule-editor>`. Covered by 18 new tests for the editor, one of which fails against the previous behaviour, and two for the card's multi-day save path.

## 2026-08-09

### Config Panel — A breadcrumb click no longer asks to discard changes

Navigating with the breadcrumb while channel config or link config held unsaved edits raised a "discard changes?" prompt, for a click that never leaves the view.

`isNavigationClick` filters links that point nowhere by comparing the href to `"#"` — but against the resolved `anchor.href`, which is an absolute URL, so after stripping the origin the value is at least `"/#"` and the check could never match. The breadcrumb is the only anchor the panel renders and it uses `href="#"`; its own `preventDefault()` comes too late, because `UnsavedGuard` listens in the capture phase. The check now reads the attribute, which is what it was written for. It is a deviation from the upstream port and marked as one in the source.

Only the bare `"#"` is filtered. Comparing paths instead would have swallowed Home Assistant's sidebar link back to the panel: the panel keeps its state in the URL hash, so that link shares the path while dropping the whole view state — the very navigation the guard exists to catch. Both cases are now covered by tests.

The global dirty state added in HA 2026.8 (`window.isDirtyState`, `dirty-state-changed`) is deliberately not used: it is an aggregate HA recomputes from a provider map local to its own bundle, and HA's confirmation dialog is itself a provider, so it clears anything the panel writes at the moment the discard prompt opens. See note 26 in CLAUDE.md.

### Tests for the config panel, the cards and the shared UI

Everything but `schedule-core` was untested — roughly 11k lines in the config panel alone, and the packages carrying all the user-facing behaviour. They now have a test setup and 142 tests across all six of them.

They run on **Vitest 4**, not on the existing Jest. Lit 3 ships ESM only, which Jest can load solely behind `--experimental-vm-modules`, and mocking under that flag needs `jest.unstable_mockModule` plus dynamic imports in every file. `schedule-core` keeps its Jest suite: it imports no Lit, its 213 tests pass unchanged, and rewriting them would buy nothing. `make test` runs both.

The seam that makes this cheap is one the code already had: every API call in every package goes through `hass.callWS()`. A fake `hass` from the new `@hmip/test-utils` therefore replaces the backend without mocking a single module. A command with no registered response rejects with a message naming it, so a forgotten stub fails where it happens rather than as a confusing render error three steps later.

`test-utils/` also carries the DOM helpers (`mount` waits out Lit's render and throws on an unregistered tag, `textOf` strips the `<style>` element jsdom forces Lit to inject), stand-ins for the `ha-*` elements Home Assistant provides at runtime, and typed fixture builders whose return types come from `@hmip/panel-api` — so a backend contract change breaks the fixtures at compile time instead of producing silently wrong test data.

Package aliases resolve to sources rather than `dist/`, so tests need no build first and fail against the code as written. Test files are excluded from every build tsconfig and type-checked by the new `tsconfig.test.json`, which `make type-check` now runs too.

New targets: `make test-core`, `make test-vitest`, `make test-pkg PKG=<name>`, `make test-coverage` (Vitest) and `make test-coverage-core` (Jest). `make test-watch` now watches the Vitest suites; the old schedule-core watcher is `make test-watch-core`.

### Config Panel — A deep link cannot re-select a dropped entry

`entry=` in the URL hash was applied without checking it against the entries the panel serves. After #89 that reopened the hole it closed: a bookmark, or a device page's `configuration_url` written before loom entries were dropped — which Home Assistant keeps in the device registry until those entities re-register — put the panel straight back onto a loom entry. In a mixed installation exactly one entry remains, so the picker is hidden and nothing on screen would have shown it had happened.

An unserved entry id is now ignored, and the rest of the link with it: its device and channel addresses mean nothing under the entry that was kept, so the panel lands on that entry's device list instead of failing later as "not found".

### Config Panel — Loom-backed entries are no longer offered

Entries running on the openccu-loom backend are filtered out of the entry picker, and the integration (2.9.1) no longer registers the panel for them at all.

This completes an argument the panel already made for two of its tabs: a loom daemon ships its own Config UI covering paramsets, direct links, schedules and change history — for **every** CCU it serves, not just the one behind the selected config entry. Two surfaces claiming one capability, the visible one narrower, is worse than one. Nothing the panel offered on loom is missing from the daemon's UI, including the radio load and device statistics, which it shows per interface across all CCUs.

The filter is needed on this side because the panel is registered once for the whole domain: a mixed installation (one CCU entry, one loom entry) still registers it, and without the filter the loom entry would remain selectable. An entry whose backend cannot be determined is kept rather than dropped — losing a CCU entry to a transient error is the worse failure.

The Integration dashboard's loom branches are gone with it: the reduced card set, the "where did these go" note, and the conditional that skipped three websocket calls. It now serves the direct-CCU backend only, which is the only backend that reaches it.

Home Assistant device pages for loom entries link at the daemon's own device view instead of this panel (see integration 2.9.1).

## 2026-07-15

### Config Panel — HA Card Styling (#75, [@smoki3](https://github.com/smoki3))

The device list and interface group headers now use Home Assistant's standard `ha-card` styling for visual consistency with the rest of HA. Introduced a dedicated `<hm-interface-header>` component.

### Config Panel — Removed Duplicated Title (#76, [@smoki3](https://github.com/smoki3))

Removed a duplicated view title in the device list.

## 2026-07-13

### Config Panel — Header Aligned to HA Design (#73, [@smoki3](https://github.com/smoki3))

Restyled the config panel header to match Home Assistant's standard toolbar/header design.

### Config Panel — CCU Dashboard for the openccu-loom Backend (#74)

Fixes the CCU tab being hidden for the `openccu-loom` backend. The tab was gated on `permissions.backend === "CCU"` (which is `central.model`). The direct-CCU (aiohomematic) backend reports `"CCU"`, but the openccu-loom backend — which mediates the very same CCU through the daemon and implements the same `homematicip_local/ccu/*` command surface — reports its own identity `"openccu-loom"`. The literal comparison therefore hid the entire CCU dashboard (inbox, service/alarm messages, install mode, firmware, signal quality, backup, system information) from every loom-backed entry, reachable only via a manual `#tab=ccu` deep link. The tab is now gated on the set of backends that serve the CCU surface.

### Config Panel — Virtualized Device List (#74)

Large installations (>100 devices) now render the device list with `ha-list-virtualized` (HA 2026.7+), which renders only the visible rows. Introduced a dedicated `<hm-device-row>` component (row markup lives in the virtualizer's shadow root and carries its own styles). Feature-detected via `customElements.get("ha-list-virtualized")` with a fallback to the plain grouped list on HA < 2026.7; the minimum supported HA stays 2026.3.

### Config Panel — Unsaved-Changes Guard (#74)

Channel config and link config now warn before discarding unsaved edits when navigating away via the HA sidebar or a browser reload/close. Ported from HA's `DirtyStateProviderMixin` / `PreventUnsavedMixin` (which cannot be imported from the built `home-assistant-frontend` package) as a Lit `ReactiveController` in `unsaved-guard.ts`.

## 2026-06-21

### Config Panel — Fix Time Selector Base Unit Mapping (#63, #64)

Fixes [#63](https://github.com/SukramJ/homematicip-local-frontend/issues/63): in a direct device link (e.g. HmIP-PCBS2), a custom on-time configured on the CCU as `3 × 100 ms = 300 ms` was shown as "Not active" with no factor field. The link time selector hard-coded a `TIME_UNITS` table that did not match the CCU's `DURATION_BASE` encoding — it invented an "inactive" unit at `base 0`, shifted every real unit up by one, and dropped the `5 min` unit entirely. As a result `base 0` (= 100 ms) was rendered as "Not active", and the factor input was hidden for `base 0`.

- **Config panel — time selector** (`components/form-time-selector.ts`):
  - Aligned `TIME_UNITS` with the authoritative CCU encoding mirrored by `aiohomematic-config`'s `_TIME_BASE_UNITS`: `base 0`=100 ms, `1`=1 s, `2`=5 s, `3`=10 s, `4`=1 min, `5`=5 min (previously missing), `6`=10 min, `7`=1 h. Removed the fake "inactive" unit — inactive is expressed as `factor=0` via the presets.
  - The custom-mode factor input is now always shown (removed the `baseValue > 0` guard), since `base 0` is a real unit.
- **Translations**: added `time_selector.unit_5minutes` (`5-minute steps` / `5-Minuten-Schritte`) to `en.json` / `de.json`.

This also corrects previously wrong duration hints across the board (e.g. `1 min` was shown as `10 s`, `5 min` as `1 min`).

## 2026-05-29

### HA 2026.6 Compatibility — `ha-radio` Removal (#60)

`ha-radio` was removed in HA 2026.6 — replaced with the webawesome-based `ha-radio-group` + `ha-radio-option` (no more `ha-formfield` wrapper). Migrated both usages in the config panel and documented the change in CLAUDE.md.

- **Config panel — form parameter** (`form-parameter.ts`): `radio_group` parameter type rewritten as `<ha-radio-group>` with `<ha-radio-option>` children. Selection via `@value-changed` (string values, parsed back to numeric option index). Removed obsolete `.radio-group` / `.radio-item` CSS classes.
- **Config panel — add link wizard** (`add-link.ts`): the `ha-radio` indicators in the channel- and peer-selection card lists were purely decorative — the surrounding `.radio-option` divs already handle click, keyboard, and `role="radio"`. Replaced with `<ha-icon icon="mdi:radiobox-marked|mdi:radiobox-blank">`, preserving the existing click/keyboard logic and visual layout.
- **CLAUDE.md**: added "`ha-radio` removed (HA 2026.6+)" section under "HA Component Compatibility" with API example, plus a note covering the other 2026.6 changes (`ha-top-app-bar` removed, `ha-drawer` → webawesome, `--mdc-drawer-width` → `--ha-sidebar-width`, `--mdc-top-app-bar-width` → `--ha-top-app-bar-width`). Notes list entry added.

## 2026-05-02

### Schedule Card — Valve as Binary, Duration Limits, Permanent-On Toggle (#57)

Addresses issues reported in [discussion #56](https://github.com/SukramJ/homematicip-local-frontend/discussions/56) for water valve devices (HmIP-WSM / ELV-SH-WSM) and silent duration clamping on the CCU.

- **@hmip/schedule-core**:
  - Switched `valve` domain from `levelType: "percentage"` to `"binary"` in `DOMAIN_FIELD_CONFIG`. Valves are open/closed devices on the CCU; previously the editor offered a 0–100% slider where any value below 100% was treated as "off" by the firmware, making it easy to accidentally close the valve by selecting 99%.
  - Added `DURATION_MAX_FACTOR = 30` constant and `getDurationLimits(unit)` helper. The CCU caps `DURATION_FACTOR`/`RAMP_TIME_FACTOR` at 30 (factor=31 is the firmware's "permanent" sentinel).
  - `isValidDuration()` now enforces the per-unit factor cap (≤ 30 for `s`/`min`/`h`, ≤ 3000 in 100 ms steps for `ms`). `validateEntry()` distinguishes "invalid format" from "factor out of range" with a clearer message.
- **@hmip/schedule-ui**:
  - `<hmip-device-schedule-editor>`: new **"Permanent"** / **"Dauerhaft"** checkbox above the duration row. When checked, the duration value/unit inputs are disabled and `duration` is set to `null`, which the backend correctly interprets as "no auto-revert". Unchecking restores a default `1s` duration.
  - Duration and ramp-time `<input type="number">` now carry `max` and `step` attributes derived from `getDurationLimits()`, so the user can no longer enter values that the device would silently clamp.
  - Switching the unit clamps the current value to the new unit's max instead of preserving an unrepresentable factor.
  - `<hmip-device-schedule-list>`: shows "Permanent" / "Dauerhaft" instead of `-` when an entry has `duration: null` and the domain supports duration.
- **Translations**: added `permanentOn` keys to `DeviceListTranslations` and `DeviceEditorTranslations`.
  - Schedule card: `"Permanent"` (en) / `"Dauerhaft"` (de)
  - Config panel: `device_schedule.permanent_on` in `en.json` / `de.json`, wired through both translation builders in `views/device-schedule.ts`.

## 2026-04-19

### Device Schedule Editor — Hide Unsupported Schedule Fields (#54)

Schedule editor inputs for fields not advertised by the device's MASTER paramset are now hidden instead of being shown as non-functional controls. This matches the backend filter introduced in aiohomematic 2026.4.16, which drops unsupported `WP_*` keys before `putParamset` so devices like HmIP-DLD (which omit `CONDITION`, `ASTRO_*`, `LEVEL_2`, `RAMP_TIME_*`) no longer silently reject the paramset.

- **@hmip/schedule-core**:
  - Added `ScheduleFieldName` union type (13 field names mirroring `aiohomematic.const.ScheduleField`)
  - Added `isScheduleFieldSupported(field, supportedFields)` helper — empty/missing list falls back to permissive rendering for backwards compatibility
  - Added `supported_schedule_fields?: string[]` to `DeviceScheduleEntityAttributes`
- **@hmip/panel-api**: Added `supported_schedule_fields: string[]` to `DeviceScheduleData`
- **@hmip/schedule-ui**:
  - `<hmip-device-schedule-editor>`: new `supportedScheduleFields?: string[]` property gates rendering of CONDITION, ASTRO_TYPE, ASTRO_OFFSET, LEVEL_2, DURATION_BASE, and RAMP_TIME_BASE controls
- **Schedule card** (`@hmip/schedule-card`): reads `supported_schedule_fields` from the entity attributes and forwards it to the editor
- **Config panel** (`@hmip/config-panel`): forwards `supported_schedule_fields` from `DeviceScheduleData` to the editor

### Config Panel — Homegear Backend Support (#54)

- Config panel is now available for all backends (CCU and Homegear) — previously the entire panel was hidden for Homegear instances
- The OpenCCU tab is only shown for CCU backends (`backend === "CCU"`); Homegear instances see Devices and Integration tabs only
- Backend restriction removed from `_any_entry_has_panel_enabled()` in `homematicip_local` — panel is now registered for all loaded entries regardless of backend type
- Added `backend` field to `UserPermissions` type (`string | null`), populated from the `get_user_permissions` WebSocket response

## 2026-04-15

### Fix: Lock Schedule Editor — Labels and Translations (#50)

- Fixed `ha-select` dropdowns using deprecated `ha-list-item` children (removed in HA 2026.3.0+). Migrated to `.options` property API.
- Renamed field labels to match CCU terminology: "Modus" → **"Zeitpunkt-Typ"**, generic "Zustand" → **"Aktion"** (door lock mode) / **"Berechtigung"** (user permission mode)
- Added dedicated `lockAction` and `lockPermission` translation keys for context-dependent field labels

### Config Panel — Channel Sort Order (#50)

Fixed channel list in device detail view sorting alphabetically by address string (1, 10, 11, 2, 3...) instead of numerically by channel number (1, 2, 3, ..., 10, 11).

### Schedule Enable/Disable — Single Channel UX (#50)

When a device has only one schedule channel, the enable/disable chip now shows **"Aktiviert"/"Deaktiviert"** (DE) or **"Enabled"/"Disabled"** (EN) instead of the channel number/name. Multi-channel devices continue to show channel names as before.

### Lock Device Schedule Support (#49)

Added schedule support for lock devices (HmIP-DLD). Lock schedules use a different model than other device types — instead of a simple on/off level, they have a **lock mode** (door lock or user permission) with mode-specific actions.

- **@hmip/schedule-core**:
  - Added `"lock"` to `ScheduleDomain` type
  - Added `LockMode` (`"door_lock"` | `"user_permission"`), `LockAction` (4 actions), `LockPermission` (`"granted"` | `"not_granted"`) types and `LOCK_ACTIONS` constant
  - Extended `SimpleScheduleEntry` with `lock_mode`, `lock_action`, `permission` fields
  - Added `lock` to `DOMAIN_FIELD_CONFIG` (binary level, no duration, no ramp time)
  - `createEmptyEntry()`: defaults lock entries to `door_lock` mode with `lock_autorelock_end` action
  - `entryToBackend()`: serializes lock-specific fields
  - `validateEntry()`: lock-specific validation (mode required, action/permission required per mode)
  - Localization: added lock domain label, lock mode/action/permission translations (en/de)
- **@hmip/schedule-ui**:
  - `<hmip-device-schedule-editor>`: new `_renderLockFields()` method — renders lock mode selector and context-dependent action/permission selector instead of level fields
  - `<hmip-device-schedule-list>`: new `_formatLockEntry()` method — displays lock action or permission label instead of on/off level
  - `DeviceListTranslations` / `DeviceEditorTranslations`: extended with lock-specific translation fields
- **Schedule card**: wired lock translations from card localization to UI component translation interfaces

### Config Panel — Weekly Program Channels Redirect to Schedules (#49)

Weekly program channels (`*_WEEK_PROFILE`) in the device detail view are now visually distinguished and redirect to the schedule editor instead of showing an empty MASTER configuration.

- Channels with type ending in `WEEK_PROFILE` (e.g. `SWITCH_WEEK_PROFILE`, `BLIND_WEEK_PROFILE`, `DIMMER_WEEK_PROFILE`) are detected automatically
- Displayed with a calendar icon, "Edit Schedule" / "Zeitplan bearbeiten" button, and hint text "Managed via schedules" / "Wird über Zeitpläne verwaltet"
- Clicking the button navigates directly to the device's schedule view
- No export/import buttons shown (not applicable for weekly program channels)
- Falls back to normal channel rendering if the device has no schedules

### Fix: Astro Offset Limit (#49) ([#39 comment](https://github.com/SukramJ/homematicip-local-frontend/discussions/39#discussioncomment-16567658))

Fixed astro offset input allowing values outside the OCCU hardware limit of -128 to +127 minutes. Previously the range was -720 to +720, which caused the CCU to silently ignore or reset out-of-range values.

- Input field: `min`/`max` changed from -720/720 to -128/127
- Validation: range check updated to -128..+127

## 2026-04-13

### Schedule Card — Compact Layout (#46) ([#3122](https://github.com/SukramJ/aiohomematic/discussions/3122))

Improved the schedule card layout to reduce vertical space usage ("Skyscraper" problem when many events are configured).

- **Smaller card title**: Reduced font size from 24px to 16px (14px on mobile) with font-weight 500, matching standard HA card styling
- **Import/Export optional**: Added `show_import_export` config option (default: `false`) — JSON import/export buttons are now hidden by default and can be enabled in the visual card editor
- **Collapse mode**: Added `collapse_after` config option (default: `5`) — when more than N entries exist, only the first N are shown with a "Show more" / "Mehr anzeigen" button to expand; set to `0` to disable collapsing
- **Add button moved to bottom**: The "Add Event" button is now at the bottom of the list instead of the top, matching the natural reading flow
- Translations added for `showMore`/`showLess` in schedule card (en/de) and config panel (en/de)
- `DeviceListTranslations` interface extended with `showMore` and `showLess` fields
- `<hmip-device-schedule-list>` component: new `collapseAfter` property (default: `0` = no collapse); config panel is unaffected

### Fix: `@hmip/panel-api` Workspace Symlink (#46)

- Fixed `@hmip/panel-api` workspace symlink missing in `node_modules/@hmip/` — Rollup left `@hmip/panel-api` imports unresolved (treated as external), causing "Failed to resolve module specifier" runtime error in the browser. Fix: `npm install` to regenerate workspace symlinks.

## 2026-04-12

### Fix: Removed Misleading "Update verfügbar" Badge (#45)

- Removed misleading "Update verfügbar" badge from CCU dashboard System Information card ([#44](https://github.com/SukramJ/homematicip-local-frontend/issues/44)) — the `has_system_update` flag from the backend indicates update **capability**, not that an actual update is available. The badge incorrectly suggested a pending update for OpenCCU users.

### Config Panel — Navigation Fix for iOS / HA Companion App (#41)

- Fixed users getting stuck in the config panel on iOS (HA Companion App) with no way to navigate back — the sidebar menu button was missing and `history.replaceState` prevented the browser back button from working
- Added toolbar with `ha-menu-button` to the config panel header, matching the standard HA panel layout
- Changed `history.replaceState` to `history.pushState` for view navigation, enabling browser/app back button support

### Weekly Program Enable/Disable for Device Schedules (#41)

Added UI toggle to enable/disable the weekly program (Wochenprogramm) for non-climate schedule devices (switches, lights, covers, valves). The toggle is only shown for devices that support this feature (HmIP devices with `WEEK_PROGRAM_CHANNEL_LOCKS` parameter). Supports **per-channel** enable/disable — each target channel can be toggled independently.

- **@hmip/schedule-core**: Added `schedule_enabled?: Record<string, boolean>` to `DeviceScheduleEntityAttributes`
- **@hmip/panel-api**: Added `schedule_enabled: Record<string, boolean> | null` to `DeviceScheduleData` type; added `setScheduleEnabled()` API function (WS type `homematicip_local/config/set_schedule_enabled`)
- **Schedule card** (`homematicip-local-schedule-card`): Added clickable channel chips above schedule list — active channels highlighted in primary color, inactive dimmed; reads `schedule_enabled` from entity attributes, calls `setScheduleEnabled(channelKey)` on click
- **Config panel**: Added clickable channel chips in device schedule view with same styling; calls `setScheduleEnabled(channelKey)` WebSocket endpoint
- **Translations**: Added weekly program labels (en/de) in both schedule card and config panel
- **Config panel** (Sync-Fix): Added reactive `schedule_enabled` sync from entity attributes — when the schedule card toggles a channel, the config panel now updates immediately (previously only the reverse direction worked); matches entities by `channel_address` (not device address) with cached entity ID lookup

## 2026-04-11

### Fix: Cards Showing "Konfigurationsfehler" in Firefox (#38)

- Fixed cards showing "Konfigurationsfehler" in Firefox ([#35](https://github.com/SukramJ/homematicip-local-frontend/issues/35)) — Firefox replaces the `customElements` registry object between ES module evaluation and later execution contexts. Elements registered via `customElements.define()` during module eval become invisible to HA's rendering pipeline. Fix: save element class constructors at module load time, then re-register them from recovery timers if missing from the current registry. Also recovers `hui-error-card` elements by calling `hui-card._loadElement()`.

## 2026-04-10

### Fix: Cards Showing Infinite Loading Spinner (#36, #37)

- Fixed cards showing infinite loading spinner in HA Card Picker and on dashboards ([#35](https://github.com/SukramJ/homematicip-local-frontend/issues/35)) — six root causes identified and fixed:
  1. **Card JS never loaded (main cause for multi-CCU setups):** `async_register_cards` silently skipped when HA frontend wasn't initialized during startup — with 4+ CCUs all entries set up before frontend is ready, and no retry occurred. Added `homeassistant_started` event listener for deferred registration (backend `panel.py`).
  2. **Status card module crash on double-load:** `@customElement()` decorators threw `DOMException` if the JS was loaded twice (duplicate resource, cache issue), aborting the entire module. Replaced with guarded `customElements.define()` in all 6 status card elements.
  3. **Status cards stuck in loading state:** `_loading = true` was never reset to `false` when `entry_id` was empty (Card Picker stub config), causing an infinite spinner.
  4. **`setConfig()` threw on empty stub config:** Schedule and climate cards threw "entity required" on `getStubConfig()` data. Now accept empty entity lists gracefully.
  5. **Duplicate Card Picker entries:** Status card `window.customCards.push()` had no duplicate guard. Added `some()` check.
  6. **Unnecessary live preview:** Climate card had `preview: true` forcing HA to render a live preview in the Card Picker. Removed.

### Fix: Device Icons Invisible in Dark Mode

- Fixed device icons invisible or poorly visible in dark mode — CCU device images (black lines on transparent background) now use `filter: invert(1) hue-rotate(180deg)` when HA dark theme is active; detection via `hass.themes.darkMode` with CSS class toggle on `:host`. Applied to device list, device detail, and channel config views.

### Security Fix

- Fixed CodeQL "Unvalidated dynamic method call" alert in lazy view loading — replaced dynamic object property lookup (`lazyViews[view]`) with explicit `switch` statement to avoid user-controlled dispatch

## 2026-04-09

### UX Review — Full CCU Parity & Mobile Optimization (#34)

Comprehensive UX review comparing the frontend against the CCU WebUI (occu), covering 57 items across 8 priority levels — all resolved.

#### Critical UX Fixes (P1)

- **Responsive schedule editor**: Replaced hardcoded grid column widths (`100px 100px 90px`) with `minmax()` for flexible layouts on small screens
- **Device schedule editor dialog**: Changed fixed `500px` max-width to `min(500px, 95vw)` for small smartphones
- **Parameter controls**: Increased desktop max-width from `200px` to `280px` for better slider/input usability
- **CCU dashboard tables → mobile card layout**: All tables (Signal Quality, Firmware, Inbox, Service Messages, Alarm Messages) now render as stacked card lists on mobile (<600px) using CSS `display: block` with `data-label` attributes
- **Filter inputs responsive**: `min-width: min(200px, 100%)`, filter bars stack vertically on mobile, sub-tabs scrollable
- **Device list search**: Migrated from custom `<input>` to `<ha-input>` for HA design consistency
- **Inline alerts instead of `alert()`**: All `alert()` calls in both schedule cards (15+ locations) replaced with dismissable `<ha-alert>` inline components
- **Landscape layout**: Schedule editor `max-height` changed from `200px` to `calc(100vh - 200px)` for usable landscape editing

#### CCU Feature Parity (P2)

- **Expert mode toggle**: `<ha-switch>` in channel config filters parameters with `hidden_by_default` flag; label and hint text localized (EN/DE)
- **Auto-detect button**: Parameters with `operations & 8` (SERVICE flag) show an `mdi:auto-fix` icon button that calls the new `determineParameter` WS endpoint; includes loading spinner and error toast
- **Link profile testing**: "Test profile" button in link config applies a profile's default values to the link paramset via new `testLinkProfile` WS endpoint
- **Firmware update trigger**: "Update" button in CCU dashboard firmware table with confirmation dialog, calls new `updateDeviceFirmware` WS endpoint
- **Device list sorting**: Pill-shaped sort buttons for Name/Address/Model with ascending/descending toggle
- **Link list sorting**: Sort by Sender/Receiver/Channel with direction toggle
- **Virtual channel badges**: Channels with number >= 50 marked with "Virtual"/"Virtuell" badge and dashed border
- **Device icons**: Already implemented in device detail header via `getDeviceIconUrl()`
- **Device-specific schedule mode hints**: Info alerts for HmIP-BSL, HmIP-RGBW, HmIP-DLD, HmIP-FLC, HmIP-DLP with localized descriptions
- **Party mode**: Evaluated — available via HA `climate.set_preset_mode(boost/away)`

#### HA Design Conformity (P3)

- **Validation errors as `<ha-alert>`**: Replaced red `<div>` error text with `<ha-alert alert-type="error">` in `form-parameter.ts` and `config-form.ts`
- **Toast notifications**: Channel config and link config already had success toasts; cards now use inline `<ha-alert>` for feedback
- **Skeleton loading**: Device list shows 5 pulsing placeholder cards during loading instead of plain text
- **Card header audit**: All views confirmed to use consistent `ha-card` + `.card-header` pattern
- **Icon button tooltips**: Added `.label` attributes to all icon buttons (Edit, Delete, Remove-Slot, Close) with new translation keys in `schedule-core`
- **Expand arrows**: Replaced ▼/▶ text characters with `mdi:chevron-down`/`mdi:chevron-right` HA icons in climate card editor
- **ha-textfield audit**: No deprecated `ha-textfield` usage found in source code

#### Mobile UX (P4)

- **Mobile day view**: Schedule grid shows single-day view on screens <600px with prev/next navigation and swipe gestures; full-width day column with larger touch targets (min-height 400px)
- **Sticky interface headers**: Device list group headers use `position: sticky` to remain visible during scrolling
- **Scrollable tab navigation**: Main tabs and CCU sub-tabs scrollable on mobile with hidden scrollbar
- **Swipe-to-delete**: Event cards in device schedule list and link cards in device links support left-swipe to reveal red delete action (80px threshold to show, 120px to trigger)
- **Bottom-sheet evaluation**: HA has no public `<ha-bottom-sheet>` component; `ha-dialog` with `100vw` on mobile is the standard pattern
- **Pull-to-refresh evaluation**: Auto-polling (5s/30s) + reload buttons already provide refresh functionality
- **Time inputs**: Already using `type="time"` for native mobile time pickers

#### Accessibility & Usability (P5)

- **aria-live regions**: Added `aria-live="polite"` to validation error containers in schedule editor, device schedule editor, and channel config
- **Disabled state contrast**: Changed `opacity: 0.3` to `opacity: 0.5` across 7 locations (undo/redo buttons, ha-button, remove-btn, ha-icon-button)
- **Keyboard navigation**: Schedule grid weekday columns now have `tabindex="0"`, `role="button"`, and Enter/Space handlers with focus-visible styling
- **Better error messages**: Replaced `String(err)` with `err.message` in device list; fixed wrong translation key in change history (`channel_config.save_failed` → `change_history.clear_failed`)
- **Profile change confirmation**: Climate card shows `confirm()` dialog when switching profiles with an open editor
- **Focus management**: Schedule editor and device schedule editor focus the first interactive element when opened
- **Copy-to-clipboard**: Device detail shows copy buttons for device address and firmware version with toast feedback

#### Visual Improvements (P6)

- **Empty states**: Device links shows `mdi:link-off` icon with message and action button; change history shows `mdi:history` icon with message
- **Consistent badge classes**: Shared `.badge` CSS classes (success/warning/error/info) in `styles.ts`; CCU dashboard badges updated to transparent rgba() backgrounds for dark mode compatibility
- **View transitions**: Added `@keyframes fadeIn` animation with `keyed()` directive for smooth view changes
- **Dark mode**: Audited all hardcoded colors; CCU dashboard badge colors updated to use CSS variables with transparent backgrounds
- **Consistent spacing**: Fixed `gap: 6px` → `8px` in shared mobile styles
- **Change history arrows**: Increased from 14px to 18px; old values styled with opacity 0.8 and smaller font, new values with success-color and bold weight

#### Code Quality & Performance (P8)

- **Session timeout indicator**: Channel config shows toast warning after 270s and auto-refreshes the server session
- **Change history error keys**: Fixed incorrect translation key; added `change_history.clear_failed`
- **Schema caching**: Change history already implements `Map<string, FormSchema>` cache with deduplication
- **Lazy loading**: CCU dashboard, integration dashboard, and change history views loaded via dynamic `import()` on first access

#### New Backend API Endpoints (in homematicip_local)

- `homematicip_local/config/determine_parameter` — Auto-detect parameter value via XML-RPC `Interface.determineParameter`
- `homematicip_local/ccu/update_firmware` — Trigger device firmware update via `device.update_firmware()`
- `homematicip_local/config/test_link_profile` — Apply link profile default values for testing

#### New Frontend API Functions (in @hmip/panel-api)

- `determineParameter(hass, entryId, interfaceId, channelAddress, parameterId)`
- `updateDeviceFirmware(hass, entryId, deviceAddress)`
- `testLinkProfile(hass, entryId, interfaceId, senderAddress, receiverAddress, profileId)`

#### Library Changes

- **aiohomematic**: Added `determine_parameter()` method to backend protocol, CCU backend (XML-RPC proxy call), and interface client
- **aiohomematic_config**: Added `operations: int` field to `FormParameter` model, populated from paramset description `OPERATIONS` bitfield

## 2026-04-08

### Integration-Bundled Cards & Shared API Library (#33)

All frontend cards are now delivered directly through the `homematicip_local` integration — no standalone HACS installation required. Cards are automatically available once the integration is loaded.

- **New package: `@hmip/panel-api`** — Shared WebSocket API client library extracted from config panel, used by all cards and the config panel
  - Types and API functions for config, integration, and CCU endpoints
  - Eliminates code duplication between config panel and cards
  - Config panel refactored to re-export from `@hmip/panel-api`
- **New package: `@hmip/status-card`** — Three Lovelace cards bundled in one JS file (42 KB):
  - **`homematicip-system-health-card`**: System health score, device statistics (total/unreachable/firmware updates), Duty Cycle and Carrier Sense levels per radio module/HAP/LAN gateway, optional incidents list with adaptive polling
  - **`homematicip-device-status-card`**: Device status overview with filtering (all/problems/unreachable/low battery/config pending), problem highlighting, configurable max devices
  - **`homematicip-messages-card`**: Service messages and alarm messages with acknowledge buttons, configurable polling
  - All editors use a dropdown for `entry_id` selection (fetches available config entries via WebSocket)
- **Climate schedule card** (`homematicip-local-climate-schedule-card`):
  - Now delivered through integration instead of standalone HACS repo
  - Removed v1 API support — only v2 WebSocket API (`callWS`) is used; `callService` calls removed
  - Removed API version badge (v1/v2) from card header
  - Raw `callWS` calls replaced with `@hmip/panel-api` functions (`setClimateActiveProfile`, `setClimateScheduleWeekday`, `reloadDeviceConfig`)
  - Entity selector now only shows climate entities with `schedule_data` attribute
  - Migration guard: if standalone HACS version is already loaded, the integration version skips registration and shows a console warning with removal instructions
- **Schedule card** (`homematicip-local-schedule-card`):
  - Now delivered through integration instead of standalone HACS repo
  - Raw `callWS` calls replaced with `@hmip/panel-api` functions (`setDeviceSchedule`, `reloadDeviceConfig`)
  - Entity selector now only shows sensor entities with `schedule_type: "default"`
  - Removed `schedule_api_version` validation — only `schedule_type` is checked
  - Migration guard: same HACS conflict detection as climate card
- **`@hmip/schedule-core` cleanup**:
  - Removed `ServiceClimateScheduleAdapter` and `ServiceDeviceScheduleAdapter` (no consumers)
  - Removed `callService` from `HomeAssistant` interface
  - Simplified `isValidScheduleEntity()` — only checks `schedule_type === "default"`, no longer requires `schedule_api_version`
- **Integration (`homematicip_local`) changes**:
  - `panel.py`: Added Lovelace card registration via `add_extra_js_url()` with MD5-based cache busting
  - `__init__.py`: Cards registered on `async_setup_entry()`, unregistered on last entry unload
  - `frontend/` directory now contains 4 JS files: config panel + 3 card bundles (573 KB total)
- **Deployment**:
  - `deploy:integration` script deploys config-panel + all cards to integration `frontend/` directory
  - `release.sh` updated for all 4 packages with integration-targeted deployment
  - GitHub Actions release workflow extended with `config-panel-v*` and `status-card-v*` tag triggers

### Non-Admin Permissions (Phase 2 — Frontend) (#33)

- Added granular permission support for non-admin users (requires backend Phase 1 in homematicip_local)
- **schedule-core**: Added `PermissionScope` and `UserPermissions` types; added `insufficientPermissions` error translation (en/de)
- **HACS Cards** (climate-schedule-card, schedule-card):
  - Removed frontend admin check (`hass.user.is_admin`) from `_isEditable` — backend now enforces permissions
  - Added Unauthorized error handling: service call rejections display a localized "insufficient permissions" message instead of raw error
- **Config Panel**:
  - Added `getUserPermissions()` API function to query effective user permissions via WebSocket
  - Panel loads permissions on startup and entry switch; falls back to admin if endpoint unavailable (backward compatible)
  - Tab visibility: Integration and OpenCCU tabs hidden for users without `system_admin` scope
  - Views receive `editable` property based on permission scopes:
    - `device-schedule`: `schedule_edit` — hides Import/Reload buttons and disables editing in read-only mode
    - `channel-config`: `device_config` — hides action bar (Save/Discard/Undo/Redo/Reset) in read-only mode
    - `device-links`: `device_links` — hides Add Link button and Configure/Delete actions in read-only mode
    - `link-config`: `device_links` — hides Save/Discard buttons in read-only mode
    - `change-history`: `system_admin` — hides Clear History button in read-only mode
  - Added permission-related translations (en/de) for read-only notices and scope requirements
- Read operations (list devices, view schedules, view paramsets) remain accessible to all authenticated users

## 2026-04-06

### Device Schedule List (#29, #32)

- Redesigned device schedule list from two-line to three-line card layout for better readability ([#28](https://github.com/SukramJ/homematicip-local-frontend/discussions/28)):
  - **Line 1**: Condition type label (e.g. "Fest wenn vor Astro", "Frühester") with edit/delete actions
  - **Line 2**: Parameter details (e.g. "16:00 / Sonnenuntergang +10min")
  - **Line 3**: Weekday badges, level value, and duration
  - Previously, complex conditions like "fixed_if_before_astro" and "fixed_if_after_astro" produced identical-looking single-line summaries — the split into label + details makes each condition type clearly distinguishable
- Added `formatConditionDisplay()` utility in `@hmip/schedule-core` that returns `{ label, details }` for structured two-line rendering (9 new tests); `formatConditionSummary()` retained for backward compatibility
- Originally redesigned from grid table to card-based two-line layout:
  - Previously, the "Time" column showed "00:00" for astro-based conditions, which was not meaningful
- Added `formatConditionSummary()` utility in `@hmip/schedule-core` that builds localized condition descriptions from entry fields (9 tests)
- Extended `DeviceListTranslations` with `conditionLabels`, `conditionSummaryLabels`, and `condition` header — updated both schedule-card and config-panel consumers
- Added "or"/"oder" translation key to schedule-card localization and config-panel translations
- Localized binary level display: switches now show "Ein"/"Aus" (DE) instead of hardcoded "On"/"Off" — added optional `binaryLabels` parameter to `formatLevel()` and `levelOn`/`levelOff` to `DeviceListTranslations`
- Improved combined astro condition descriptions: "fixed_if_before_astro" and "fixed_if_after_astro" (and their astro-first counterparts) are now distinguishable — e.g. "16:00 wenn vor Sonnenuntergang +10min" vs "16:00 wenn nach Sonnenuntergang +10min" instead of the previous identical "16:00 / Sonnenuntergang +10min"
- Added `ifBefore`/`ifAfter` to `ConditionSummaryLabels` interface with translations in schedule-card (en/de) and config-panel (en/de)

### Improved Mobile Layout Across All Packages (#29)

- Improved mobile layout across all packages:
  - **Device schedule editor**: dialog content now scrollable with height constraints (`--ha-dialog-max-height`), sticky footer keeps Save/Cancel buttons always visible on mobile
  - **Climate schedule grid**: increased copy/paste icon button touch targets to 44px minimum on mobile (was 20–24px)
  - **Device schedule list**: widened action/time columns at 480px breakpoint, icon buttons enlarged to 44px touch targets
  - **Config panel form**: added mobile breakpoints for config-form (reduced indentation for nested fields, full-width time inputs) and form-parameter (full-width number/text inputs, 44px radio items)
  - **iOS zoom prevention**: all form inputs use `font-size: 16px` on mobile to prevent Safari auto-zoom

## 2026-04-05

### Fix: `ha-slider` Event Handling Across All Packages (#27)

- Fixed `ha-slider` event handling across all packages — HA 2026.3.0 rewrote `ha-slider` from `mwc-slider` to webawesome, which fires native `change` events instead of `value-changed` CustomEvents. Migrated config panel (`form-parameter.ts`) and schedule-ui (`device-schedule-editor.ts` level/slat sliders) to use `@change` with `e.target.value`
- Improved device schedule editor mobile layout — footer buttons stack vertically at narrow widths for better touch targets

## 2026-03-30

### HA 2026.3.0+ / 2026.4.0+ Compatibility (#25)

- Fixed `ha-dialog` action buttons not rendering — `slot="primaryAction"` / `slot="secondaryAction"` no longer work after HA rewrote `ha-dialog` from `mwc-dialog` to webawesome. Moved Save/Cancel buttons into the dialog content for both `<hmip-schedule-editor>` (climate) and `<hmip-device-schedule-editor>` (device)
- Removed deprecated `scrimClickAction` and `escapeKeyAction` attributes from all `ha-dialog` usages — these mwc-dialog attributes are ignored by the new webawesome implementation
- Replaced all `--mdc-*` CSS custom properties with HA-native equivalents across all packages (34 occurrences in 15 files):
  - `--mdc-dialog-max-width/height` → `--ha-dialog-max-width/height`
  - `--mdc-icon-button-size` → `--ha-icon-button-size`
  - `--mdc-icon-size` → `--ha-icon-button-icon-size` (icon buttons) / `--ha-icon-display-size` (standalone icons)
  - `--mdc-theme-primary` → `--ha-button-color` (buttons) / `color` (progress indicators)
  - `--mdc-typography-button-font-size` → `font-size`
- Migrated `ha-textfield` to `ha-input` in CCU dashboard filter bars (Signal Quality + Firmware tables) — `ha-textfield` is deprecated in HA 2026.4 and will be removed in 2026.5

## 2026-03-29

### Config Panel — Removed Frontend Message Enrichment

- Removed frontend message enrichment for service and alarm messages — `display_name`, `message_code`, and `msg_type_name` are now provided by aiohomematic 2026.3.20; removed `_messageNameLabel()` and `_serviceMessageTypeLabel()` helper methods and 19 `msg_name_*`/`msg_type_*` translation keys per language

## 2026-03-26

### Config Panel — CCU Inbox, Service & Alarm Messages (#22)

- Added CCU inbox, service messages, and alarm messages to OpenCCU dashboard:
  - **Inbox**: lists new devices not yet accepted, with "Accept" button per device
  - **Service Messages**: detailed list with device name, address, message type (Generic/Sticky/Config Pending), timestamp, counter, and "Acknowledge" button for quittable messages
  - **Alarm Messages**: detailed list with name, description, last trigger, timestamp, counter, and "Acknowledge" button
  - All three cards are always visible on the Messages sub-tab (show "No messages" when empty)
  - Added `panel-api.ts` functions: `getInboxDevices`, `acceptInboxDevice`, `getServiceMessages`, `acknowledgeServiceMessage`, `getAlarmMessages`, `acknowledgeAlarmMessage`
  - Requires new backend WebSocket endpoints in homematicip_local and `acknowledge_message` Rega script in aiohomematic
- OpenCCU dashboard: added sub-tab navigation (General, Messages, Signal Quality, Firmware) to organize the growing number of dashboard cards
  - Messages tab shows a badge with the total count of inbox devices + service messages + alarm messages

## 2026-03-23

### Config Panel — Easymode Paramset Editor (#21)

- Added Easymode support for paramset editor:
  - **Conditional visibility** (`visible_when`): parameters can be shown/hidden based on other parameter values, enabling context-dependent forms
  - **Preset dropdowns** (`presets`): parameters with predefined values render as a dropdown instead of raw input; optional "Custom..." entry reveals a number input for manual values
  - **Subset groups** (`subset_groups`): groups of related parameters are collapsed into a single dropdown that sets all member values at once (e.g. selecting a mode preset applies multiple parameter values)
- Added cross-validation translations (en/de) for min/max, level range, and threshold constraints
- Device detail: RSSI Peer is now always displayed (shows "—" when unavailable instead of being hidden)
- Device detail: Duty Cycle displayed as Yes/No instead of raw numeric value, label renamed to "DC Limit"/"DC-Limit"
- Device detail: Reachability displayed as Yes/No instead of "Reachable"/"Unreachable"

## 2026-03-20

### Config Panel — Paramset Editor Presets & Help Text (#16)

- Added parameter help text support: `FormParameter.description` field renders Markdown-formatted help text below each parameter using `<ha-markdown>` (requires aiohomematic-config 2026.2.11+)
- MASTER paramset: Unit/Value parameter pairs (e.g. `*_UNIT` + `*_VALUE`) are now displayed as a single preset dropdown instead of two separate rows, matching the CCU behavior
- 13 standard Homematic time presets (100ms–15 minutes) with localized labels (EN/DE)
- "Custom value" / "Wert eingeben" option reveals the original unit and value fields for manual entry
- Automatic detection: if current values match a preset, the preset is shown; otherwise custom mode with detail fields
- Dropdown and radio group options now use translated labels from the backend's `option_labels` field (e.g. "Off Delay" instead of raw "OFF_DELAY")

### Config Panel — Dashboard Polish (#16)

- Fixed Integration dashboard showing stale system status ("Initializing" / 1%) even when the integration was fully connected — the `CentralHealth.central_state` was not synchronized after state machine transitions. Added `sync_central_state()` to update the cached health state after each state evaluation. (requires aiohomematic update)
- Fixed Integration dashboard health score displaying 1% instead of 85% — the backend returns a 0.0–1.0 float but the frontend displayed it without converting to percent
- Aligned Integration dashboard health score calculation with the HA sensor (`sensor.*_systemzustand`) — now uses binary client availability (healthy/total) instead of the weighted activity-based score. (requires aiohomematic update)
- Added auto-polling to Integration dashboard — refreshes every 5s during initialization, every 30s once stable
- OpenCCU dashboard: all table columns are now sortable (Model, Interface, Reachable, Battery in Signal Quality; Model, Available FW in Firmware Overview) with a generic comparator supporting string, number, boolean, and null values
- OpenCCU dashboard: added filter bars for Signal Quality and Firmware tables (shown when >10 devices) — free-text search across device name and model, plus dropdown filters for Interface, Reachable, Battery (Signal Quality) and Status (Firmware Overview), with result counter
- OpenCCU dashboard: removed Signal column from Signal Quality table (redundant with RSSI)
- OpenCCU dashboard: removed Hub Messages section (data not reliably matching CCU WebUI)
- OpenCCU dashboard: removed "Backup available" badge from System Information
- OpenCCU dashboard: moved Actions card directly below System Information for better discoverability

### Fixes (#16)

- Removed non-functional "Active profile" button from config panel climate schedule view — the button called the wrong service. Profile activation now happens automatically when selecting a profile from the dropdown.
- Config panel profile dropdown now shows which profile is active on the device (e.g. "Profil 1 (Aktives Profil)") using the `device_active_profile_index` from the backend
- Fixed copy/paste schedule icons overflowing out of the weekday header box at narrow widths in the climate schedule grid — reduced icon button sizes at mobile breakpoints and added overflow constraints
- Fixed UTF-8 link names showing as mojibake (e.g. "KÃ¼chenblock" instead of "Küchenblock") — the CCU stores link names as UTF-8 but the XML-RPC transport decodes them as ISO-8859-1. Added `fix_xml_rpc_encoding()` in aiohomematic to re-decode NAME and DESCRIPTION fields correctly. (requires aiohomematic update)
- Fixed `ha-select` event leaking in paramset editor — `value-changed` events from `ha-select` leaked through the shadow DOM hierarchy, corrupting the pending changes state with undefined parameter keys
- Fixed `ha-select` dropdown closing the device schedule editor dialog — `ha-select` fires an internal `closed` event that bubbled up to the outer `ha-dialog`
- Fixed editor dialog closing on save when validation errors exist — removed `dialogAction="close"` from save button
- Fixed device schedule entries without target channels not being shown in the schedule list
- Target channels are now optional — entries without channels are displayed dimmed (opacity 0.5)
- Removed frontend `target_channels` validation (CCU allows `TARGET_CHANNELS = 0`)
- Config panel auto-selects first device in schedule view when no matching device is found

## 2026-03-10

### Config Panel — OpenCCU Dashboard Auto-Polling

- Added auto-polling to OpenCCU dashboard — refreshes all data (system info, signal quality, firmware, install mode) every 30s; loading spinner only shown on initial load

## 2026-03-09

### Config Panel — Install Mode Fixes

- Fixed install mode countdown not updating after activation — added 1-second polling that automatically fetches the current status and stops when the countdown expires or the component is removed
- Fixed install mode showing activate button for interfaces not configured in the integration (e.g. BidCos-RF) — added `available` flag to the `get_install_mode_status` WebSocket API response; the panel now only renders interfaces that are actually configured (requires homematicip_local backend update)
- Refactored install mode card rendering to eliminate duplicated HmIP/BidCos template code

## 2026-03-05

### Config Panel — Integration & OpenCCU Tabs (#13)

- Added tabbed navigation: panel now has three top-level tabs — Devices, Integration, and OpenCCU — with URL hash routing (`tab=` parameter)
- Added Integration dashboard (`hm-integration-dashboard`): system health, device statistics, command throttle status, incidents list with clear action, and cache management
- Added OpenCCU dashboard (`hm-ccu-dashboard`): system information, hub/service/alarm messages, install mode activation, signal quality overview, firmware overview with refresh, and CCU backup creation
- Added `panel-api.ts` — dedicated WebSocket API client for dashboard data (system health, throttle stats, incidents, device statistics, system information, hub data, install mode, signal quality, firmware overview, backup)

### Fix: `ha-select` Compatibility with HA 2026.3.0+ (#12)

- Fixed `ha-select` compatibility with Home Assistant 2026.3.0+ — HA rewrote `ha-select` to use `ha-dropdown` (webawesome) internally, replacing the old `mwc-select`. `ha-list-item` children are no longer recognized. Migrated all `ha-select` usages across all packages to use the `.options` property (array of `{ value, label }`) instead of slotted `ha-list-item` children, and `@selected` event with `e.detail.value`. Affected: config panel (device-schedule, device-list, link-config, form-parameter, config-form, form-time-selector), schedule-ui (device-schedule-editor), climate-schedule-card, and schedule-card.

## 2026-03-01

### Fix: False Dirty State in Link Config Editor

- Fixed false dirty state when opening link config editor without making changes — `ha-select` and `ha-slider` fire events on initial render, which were incorrectly treated as user changes. Added guards in dropdown, slider, time preset selector, and profile selector to suppress no-op events.

## 2026-02-28

### Config Panel — Device Icons (#10)

- Added device icons: device list, device detail, and channel config views now display device images from the CCU via proxy endpoint (`/api/homematicip_local/<entry_id>/device_icon/<filename>`). Graceful fallback when icon is unavailable.

## 2026-02-26

### Migrated UI to Home Assistant Built-in Components (#4)

- Migrated all UI elements to Home Assistant built-in components (`ha-slider`, `ha-switch`, `ha-select`, `ha-radio`, `ha-button`, `ha-icon-button`)

## 2026-02-24

### Switch Schedule Cards to WebSocket API for V2 Entities (#3)

- **Switch schedule cards to WebSocket API for V2 entities** (`climate-schedule-card`, `schedule-card`): V2 backend communication now uses `hass.callWS()` instead of `hass.callService()`. V1 entities continue to use service calls unchanged.
  - Climate card (V2): `set_climate_active_profile`, `set_climate_schedule_weekday`, `reload_device_config` use WebSocket endpoints
  - Schedule card: `set_device_schedule`, `reload_device_config` use WebSocket endpoints
  - All WebSocket calls require `entry_id` (from entity `config_entry_id` attribute)
- **Read-only mode for non-admin users**: cards are automatically read-only when `hass.user.is_admin` is `false`; edit UI (weekday click, import, paste, hint text) is hidden for non-admin users, while export and the profile selector remain accessible. (Later replaced by backend-enforced permissions — see [2026-04-08](#non-admin-permissions-phase-2--frontend-33).)
- **schedule-core types**: added `HassUser` interface (`id`, `name`, `is_owner`, `is_admin`) and optional `user?: HassUser` on `HomeAssistant`; added `config_entry_id` to `ClimateScheduleEntityAttributes` and `DeviceScheduleEntityAttributes` for WebSocket API calls.

## 2026-02-22

### New Package: @hmip/schedule-ui (#2)

- **@hmip/schedule-ui** v1.0.0 — Shared Lit web components for schedule editing, used by both the HACS cards and the config panel

#### Climate Schedule Components

- Extracted `<hmip-schedule-grid>` (visual 7-day timeline with color-coded temperature blocks) and `<hmip-schedule-editor>` (edit dialog with weekday tabs, undo/redo, slot editing) from `climate-schedule-card` into `@hmip/schedule-ui`
- Refactored `@hmip/climate-schedule-card` to use shared components (~3170 LOC → ~770 LOC)
- Integrated shared climate schedule components into `@hmip/config-panel`, replacing the basic form-based editor with the same visual grid and editor dialog used by the card

#### Device Schedule Components

- Extracted `<hmip-device-schedule-list>` (weekday-grouped event list with edit/delete/add) and `<hmip-device-schedule-editor>` (modal form editor for time, condition, weekdays, level, duration, ramp time, channels) from `schedule-card` into `@hmip/schedule-ui`
- Refactored `@hmip/schedule-card` to use shared components (~1724 LOC → ~530 LOC)
- Integrated shared device schedule components into `@hmip/config-panel`, replacing the basic read-only table with the full interactive list and editor

#### Translations

- Added 30+ climate schedule editor keys to config panel translations (en/de)
- Added 18 device schedule editor keys to config panel translations (en/de), including condition labels, astro fields, level on/off, slat position, ramp time

#### Infrastructure

- Added `packages/schedule-ui` to workspace configuration
- Added `build:ui` script to root package.json
- Updated TypeScript project references and path mappings for all consumer packages

## 2026-02-21 — Initial Release (1.0.0)

Initial release of the HomematicIP Local Frontend monorepo, consolidating all frontend packages into a single development environment.

### Packages

- **@hmip/schedule-core** v1.0.0 — Shared schedule logic, types, adapters, localization, and utilities
- **@hmip/climate-schedule-card** v0.10.0 — Lovelace card for thermostat schedule editing
- **@hmip/schedule-card** v0.1.0 — Lovelace card for device schedule editing (switches, lights, covers, valves)
- **@hmip/config-panel** v1.0.0 — Integration config panel for device configuration, paramset editing, and linking

### Highlights

- Monorepo architecture with npm workspaces
- Shared `schedule-core` library with full test coverage (9 suites, 187 tests)
- Two schedule adapters: Service (HACS cards) and WebSocket (config panel)
- Localization support for English and German
- Automated deploy and release scripts for all packages
- CI pipeline with lint, type-check, test, and build (Node.js 20.x + 22.x)
- Config panel migrated from standalone `homematicip-local-config-panel` repo
