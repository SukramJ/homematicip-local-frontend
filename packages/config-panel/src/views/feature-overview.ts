import { LitElement, html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { safeCustomElement } from "../safe-element";
import { sharedStyles } from "../styles";
import { localize } from "../localize";
import { getFeatureOverview } from "../panel-api";
import { catalogText } from "./feature-overview-text";
import type { HomeAssistant } from "../types";
import type {
  FeatureCatalog,
  FeatureCatalogFeature,
  FeatureOverview,
  FeatureState,
  FeatureUnlock,
  LocalizedText,
} from "../panel-api";
import { errorMessage } from "@hmip/panel-api";

/** Group of a feature the catalog does not know (a daemon newer than the catalog). */
const OTHER_GROUP = "other";

/**
 * The integration options an unlock hint of kind `config` names, mapped to the
 * key of their label. A name not listed here is shown as sent.
 */
const CONFIG_LABEL_KEYS: Record<string, string> = {
  enable_sysvar_scan: "feature_overview.config.enable_sysvar_scan",
  enable_program_scan: "feature_overview.config.enable_program_scan",
  SYSVAR_VALUE_CHANGE: "feature_overview.config.sysvar_value_change",
  // homematicip_local leaves this set empty exactly when MQTT is enabled
  interfaces_requiring_periodic_refresh: "feature_overview.config.mqtt",
};

const REASON_BADGE: Record<string, string> = {
  not_configured: "warning",
  missing_scope: "warning",
  addon_not_running: "warning",
  probe_failed: "warning",
  not_ready: "info",
};

/**
 * The catalog columns (`<variant>/<path>`) to compare against, in catalog
 * order: the own variant's paths, or every column when `all` is set.
 */
export function comparisonColumns(
  catalog: FeatureCatalog,
  variant: string,
  all: boolean,
): string[] {
  const columns: string[] = [];
  for (const [key, info] of Object.entries(catalog.variants)) {
    if (!all && key !== variant) continue;
    for (const path of info.paths) columns.push(`${key}/${path}`);
  }
  return columns;
}

interface FeatureRow {
  state: FeatureState;
  feature?: FeatureCatalogFeature;
}

/** The runtime states grouped by catalog group, groups in catalog order. */
export function groupFeatures(overview: FeatureOverview): [string, FeatureRow[]][] {
  const byKey = new Map(overview.catalog.features.map((f) => [f.key, f]));
  const groups = new Map<string, FeatureRow[]>();
  for (const f of overview.catalog.features) {
    if (!groups.has(f.group)) groups.set(f.group, []);
  }
  for (const state of overview.features) {
    const feature = byKey.get(state.key);
    const group = feature?.group ?? OTHER_GROUP;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push({ state, feature });
  }
  return [...groups].filter(([, rows]) => rows.length > 0);
}

@safeCustomElement("hm-feature-overview")
export class HmFeatureOverview extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property() public entryId = "";

  @state() private _overview: FeatureOverview | null = null;
  @state() private _loading = true;
  @state() private _error = "";
  @state() private _compareAll = false;

  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has("entryId") && this.entryId) {
      this._fetch();
    }
  }

  private async _fetch(): Promise<void> {
    this._loading = true;
    this._error = "";
    try {
      this._overview = await getFeatureOverview(this.hass, this.entryId);
    } catch (err) {
      this._overview = null;
      this._error = errorMessage(err);
    } finally {
      this._loading = false;
    }
  }

  private _l(key: string, params?: Record<string, string | number>): string {
    return localize(this.hass, key, params);
  }

  private get _language(): string {
    return this.hass.config.language ?? "en";
  }

  private _text(text: LocalizedText | undefined, fallback: string): string {
    return catalogText(text, this._language) || fallback;
  }

  private _variantName(catalog: FeatureCatalog, variant: string): string {
    return this._text(catalog.variants[variant]?.name, variant);
  }

  private _pathName(catalog: FeatureCatalog, path: string): string {
    return this._text(catalog.paths[path]?.name, path);
  }

  render() {
    if (!this.entryId) {
      return html`<div class="empty-state">${this._l("device_list.no_entry_selected")}</div>`;
    }
    if (this._loading) {
      return html`<div class="loading">${this._l("common.loading")}</div>`;
    }
    if (this._error || !this._overview) {
      return html`<div class="error">${this._error}</div>`;
    }
    const overview = this._overview;
    const columns = comparisonColumns(overview.catalog, overview.variant, this._compareAll);
    return html`
      ${this._renderSystemCard(overview)}
      <ha-card>
        <div class="card-header">
          <span>${this._l("feature_overview.features")}</span>
          <label class="compare-toggle">
            <ha-switch
              .checked=${this._compareAll}
              @change=${(e: Event) => {
                this._compareAll = (e.target as HTMLInputElement).checked;
              }}
            ></ha-switch>
            <span>${this._l("feature_overview.compare_all")}</span>
          </label>
        </div>
        <div class="card-content">${this._renderTable(overview, columns)}</div>
      </ha-card>
    `;
  }

  private _renderSystemCard(overview: FeatureOverview) {
    const { catalog } = overview;
    const note = catalogText(catalog.variants[overview.variant]?.note, this._language);
    const variant =
      overview.variant in catalog.variants
        ? this._variantName(catalog, overview.variant)
        : this._l("feature_overview.variant_unknown");
    return html`
      <ha-card>
        <div class="card-header">${this._l("feature_overview.system")}</div>
        <div class="card-content">
          <div class="kv-grid">
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.variant")}</span>
              <span class="kv-value variant">${variant}</span>
              ${note ? html`<span class="kv-note">${note}</span>` : nothing}
            </div>
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.path")}</span>
              <span class="kv-value">${this._pathName(catalog, overview.path)}</span>
            </div>
            ${
              overview.backend
                ? html`<div class="kv-item">
                    <span class="kv-label">${this._l("feature_overview.backend")}</span>
                    <span class="kv-value">${overview.backend}</span>
                  </div>`
                : nothing
            }
            ${
              overview.version
                ? html`<div class="kv-item">
                    <span class="kv-label">${this._l("feature_overview.version")}</span>
                    <span class="kv-value">${overview.version}</span>
                  </div>`
                : nothing
            }
            ${
              overview.interfaces.length
                ? html`<div class="kv-item">
                    <span class="kv-label">${this._l("feature_overview.interfaces")}</span>
                    <span class="kv-value interfaces">
                      ${overview.interfaces.map(
                        (i) =>
                          html`<span
                            class="badge ${
                              overview.polled_interfaces.includes(i) ? "warning" : "success"
                            }"
                            >${i} ·
                            ${this._l(
                              overview.polled_interfaces.includes(i)
                                ? "feature_overview.delivery.poll"
                                : "feature_overview.delivery.push",
                            )}</span
                          >`,
                      )}
                    </span>
                  </div>`
                : nothing
            }
            ${
              overview.value_change_supported !== null
                ? html`<div class="kv-item">
                    <span class="kv-label">${this._l("feature_overview.value_change")}</span>
                    <span class="kv-value"
                      >${this._l(
                        overview.value_change_supported
                          ? "feature_overview.value_change_yes"
                          : "feature_overview.value_change_no",
                      )}</span
                    >
                  </div>`
                : nothing
            }
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderTable(overview: FeatureOverview, columns: string[]) {
    const own = `${overview.variant}/${overview.path}`;
    const { catalog } = overview;
    return html`
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th class="feature-col">${this._l("feature_overview.feature")}</th>
              <th class="state-col">${this._l("feature_overview.state")}</th>
              ${columns.map((column) => {
                const [variant, path] = column.split("/");
                return html`<th class="cmp ${column === own ? "own" : ""}" data-column=${column}>
                  <span class="cmp-variant">${this._variantName(catalog, variant)}</span>
                  <span class="cmp-path">${this._pathName(catalog, path)}</span>
                </th>`;
              })}
            </tr>
          </thead>
          ${groupFeatures(overview).map(
            ([group, rows]) => html`
              <tbody>
                <tr class="group-row">
                  <th colspan=${2 + columns.length}>
                    ${this._l(`feature_overview.groups.${group}`)}
                  </th>
                </tr>
                ${rows.map((row) => this._renderRow(overview, row, columns, own))}
              </tbody>
            `,
          )}
        </table>
      </div>
      <div class="legend">
        <span><span class="cell supported">✓</span> ${this._l("feature_overview.supported")}</span>
        <span
          ><span class="cell conditional">◐</span> ${this._l("feature_overview.conditional")}</span
        >
        <span
          ><span class="cell unsupported">—</span> ${this._l("feature_overview.unsupported")}</span
        >
      </div>
    `;
  }

  private _renderRow(overview: FeatureOverview, row: FeatureRow, columns: string[], own: string) {
    const { state, feature } = row;
    return html`
      <tr data-key=${state.key}>
        <td class="feature-col">
          <div class="feature-name">${this._text(feature?.name, state.key)}</div>
          ${state.available ? nothing : this._renderUnlock(overview.catalog, state.unlock)}
        </td>
        <td class="state-col">${this._renderState(state)}</td>
        ${columns.map((column) => {
          const cell = feature?.support[column];
          const status = cell?.status ?? "unsupported";
          const title =
            status === "conditional"
              ? (cell?.requires ?? []).map((r) => this._unlockText(overview.catalog, r)).join("; ")
              : this._l(`feature_overview.${status}`);
          return html`<td class="cmp ${column === own ? "own" : ""}">
            <span class="cell ${status}" title=${title}
              >${status === "supported" ? "✓" : status === "conditional" ? "◐" : "—"}</span
            >
          </td>`;
        })}
      </tr>
    `;
  }

  private _renderState(state: FeatureState) {
    if (!state.available) {
      const reason = state.reason ?? "not_supported_by_system";
      return html`<span class="badge reason ${REASON_BADGE[reason] ?? "muted"}"
        >${this._l(`feature_overview.reasons.${reason}`)}</span
      >`;
    }
    const interval =
      state.poll_interval_s !== undefined && state.delivery !== "push"
        ? html`<span class="interval"
            >${this._l("feature_overview.every_seconds", { seconds: state.poll_interval_s })}</span
          >`
        : nothing;
    return html`<span class="badge delivery ${state.delivery === "push" ? "success" : "info"}"
        >${this._l(`feature_overview.delivery.${state.delivery}`)}</span
      >${interval}`;
  }

  private _renderUnlock(catalog: FeatureCatalog, unlock: FeatureUnlock[]) {
    if (unlock.length === 0) return nothing;
    const variants = unlock.filter((u) => u.kind === "variant");
    const others = unlock.filter((u) => u.kind !== "variant");
    return html`<ul class="unlock">
      ${others.map((u) => html`<li>${this._unlockText(catalog, u)}</li>`)}
      ${
        variants.length
          ? html`<li>
              ${this._l("feature_overview.unlock.variants", {
                variants: variants.map((u) => this._variantName(catalog, u.value)).join(", "),
              })}
            </li>`
          : nothing
      }
    </ul>`;
  }

  private _unlockText(catalog: FeatureCatalog, unlock: FeatureUnlock): string {
    const note = catalogText(unlock.note, this._language);
    switch (unlock.kind) {
      case "config": {
        const labelKey = CONFIG_LABEL_KEYS[unlock.value];
        return this._l("feature_overview.unlock.config", {
          name: labelKey ? this._l(labelKey) : unlock.value,
        });
      }
      case "path":
        return this._l("feature_overview.unlock.path", {
          path: this._pathName(catalog, unlock.value),
        });
      case "variant":
        return this._l("feature_overview.unlock.variants", {
          variants: this._variantName(catalog, unlock.value),
        });
      case "addon":
        return note || this._l("feature_overview.unlock.addon", { name: unlock.value });
      case "scope":
        return this._l("feature_overview.unlock.scope", { name: unlock.value });
      default:
        return this._l("feature_overview.unlock.requires", { name: note || unlock.value });
    }
  }

  static styles = [
    sharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      ha-card {
        border-radius: var(--ha-card-border-radius, 12px);
        background: var(--ha-card-background, var(--card-background-color, #fff));
        box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0, 0, 0, 0.1));
        overflow: hidden;
      }

      .card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }

      .compare-toggle {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        font-weight: normal;
        cursor: pointer;
      }

      .kv-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
        gap: 12px;
      }

      .kv-item {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .kv-label {
        font-size: 12px;
        color: var(--secondary-text-color);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .kv-value {
        font-size: 16px;
        font-weight: 500;
      }

      .kv-note {
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      .interfaces {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }

      .table-wrap {
        overflow-x: auto;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14px;
      }

      th,
      td {
        padding: 6px 8px;
        text-align: left;
        vertical-align: top;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
      }

      thead th {
        font-size: 12px;
        font-weight: 500;
        color: var(--secondary-text-color);
        vertical-align: bottom;
      }

      .group-row th {
        padding-top: 16px;
        font-size: 13px;
        font-weight: 500;
        color: var(--primary-color);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .feature-col {
        min-width: 180px;
      }

      .state-col {
        white-space: nowrap;
      }

      .cmp {
        text-align: center;
        white-space: nowrap;
      }

      .cmp-variant,
      .cmp-path {
        display: block;
      }

      .cmp-path {
        font-weight: normal;
      }

      .cmp.own {
        background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.1);
      }

      thead .cmp.own {
        color: var(--primary-color);
      }

      .cell.supported {
        color: var(--success-color, #4caf50);
      }

      .cell.conditional {
        color: var(--warning-color, #ff9800);
        cursor: help;
      }

      .cell.unsupported {
        color: var(--disabled-text-color, #9e9e9e);
      }

      .badge.muted {
        background: rgba(var(--rgb-disabled-color, 158, 158, 158), 0.2);
        color: var(--secondary-text-color);
      }

      .interval {
        margin-left: 6px;
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      .unlock {
        margin: 4px 0 0;
        padding-left: 18px;
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        margin-top: 12px;
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      @media (max-width: 600px) {
        .cmp,
        .compare-toggle,
        .legend {
          display: none;
        }
      }
    `,
  ];
}
