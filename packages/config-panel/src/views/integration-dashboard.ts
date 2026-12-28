import { LitElement, html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { safeCustomElement } from "../safe-element";
import { sharedStyles } from "../styles";
import { localize } from "../localize";
import { showConfirmationDialog, showToast } from "../ha-helpers";
import {
  getSystemHealth,
  getCommandThrottleStats,
  getIncidents,
  clearIncidents,
  clearCache,
  getDeviceStatistics,
  getFeatureOverview,
} from "../panel-api";
import type { HomeAssistant } from "../types";
import type {
  SystemHealthData,
  ThrottleStats,
  IncidentsResult,
  DeviceStatistics,
  FeatureOverview,
} from "../panel-api";
import { catalogText } from "./feature-overview-text";
import { errorMessage, loadEntryEntityIds, getRadioLevels, dcLevelClass, csLevelClass } from "@hmip/panel-api";

@safeCustomElement("hm-integration-dashboard")
export class HmIntegrationDashboard extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property() public entryId = "";

  @state() private _health: SystemHealthData | null = null;
  @state() private _throttle: Record<string, ThrottleStats> | null = null;
  @state() private _incidents: IncidentsResult | null = null;
  @state() private _deviceStats: DeviceStatistics | null = null;
  @state() private _loading = true;
  @state() private _error = "";
  @state() private _entryEntityIds?: Set<string>;
  @state() private _features: FeatureOverview | null = null;

  private _pollTimer?: ReturnType<typeof setTimeout>;
  private static readonly _POLL_INTERVAL_FAST = 5000;
  private static readonly _POLL_INTERVAL_SLOW = 30000;
  private static readonly _STABLE_STATES = ["RUNNING", "running"];

  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has("entryId") && this.entryId) {
      this._stopPolling();
      this._fetchAll();
      this._fetchFeatures();
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopPolling();
  }

  private _isStableState(): boolean {
    return (
      this._health !== null &&
      HmIntegrationDashboard._STABLE_STATES.includes(this._health.central_state)
    );
  }

  private _scheduleNextPoll(): void {
    this._stopPolling();
    const interval = this._isStableState()
      ? HmIntegrationDashboard._POLL_INTERVAL_SLOW
      : HmIntegrationDashboard._POLL_INTERVAL_FAST;
    this._pollTimer = setTimeout(() => this._fetchAll(), interval);
  }

  private _stopPolling(): void {
    if (this._pollTimer !== undefined) {
      clearTimeout(this._pollTimer);
      this._pollTimer = undefined;
    }
  }

  private async _fetchAll(): Promise<void> {
    if (!this.entryId) return;
    const isInitialLoad = this._deviceStats === null;
    if (isInitialLoad) {
      this._loading = true;
    }
    this._error = "";
    try {
      this._deviceStats = await getDeviceStatistics(this.hass, this.entryId);
      const [health, throttle, incidents] = await Promise.all([
        getSystemHealth(this.hass, this.entryId),
        getCommandThrottleStats(this.hass, this.entryId),
        getIncidents(this.hass, this.entryId),
      ]);
      this._health = health;
      this._throttle = throttle;
      this._incidents = incidents;

      if (!this._entryEntityIds) {
        await this._loadEntryEntityIds();
      }
    } catch (err) {
      this._error = errorMessage(err);
    } finally {
      this._loading = false;
      this._scheduleNextPoll();
    }
  }

  /**
   * Load the feature overview once per entry. It changes only with the
   * backend's configuration, so it is not polled; a failure hides the card
   * instead of failing the dashboard.
   */
  private async _fetchFeatures(): Promise<void> {
    const entryId = this.entryId;
    this._features = null;
    try {
      const overview = await getFeatureOverview(this.hass, entryId);
      if (entryId === this.entryId) this._features = overview;
    } catch {
      // the card stays hidden
    }
  }

  private _showFeatureOverview(): void {
    this.dispatchEvent(new CustomEvent("show-feature-overview", { bubbles: true, composed: true }));
  }

  private _renderFeaturesCard() {
    const overview = this._features;
    if (!overview) return nothing;
    const lang = this.hass.config.language ?? "en";
    const variant = catalogText(overview.catalog.variants[overview.variant]?.name, lang);
    const path = catalogText(overview.catalog.paths[overview.path]?.name, lang) || overview.path;
    const available = overview.features.filter((f) => f.available);
    const pushed = available.filter((f) => f.delivery === "push").length;
    const polled = available.length - pushed;
    return html`
      <ha-card class="features-card">
        <div class="card-header">${this._l("feature_overview.title")}</div>
        <div class="card-content">
          <div class="kv-grid">
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.variant")}</span>
              <span class="kv-value"
                >${variant || this._l("feature_overview.variant_unknown")}</span
              >
            </div>
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.path")}</span>
              <span class="kv-value">${path}</span>
            </div>
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.available")}</span>
              <span class="kv-value available-count"
                >${this._l("feature_overview.available_of", {
                  available: available.length,
                  total: overview.features.length,
                })}</span
              >
            </div>
            <div class="kv-item">
              <span class="kv-label">${this._l("feature_overview.delivery_label")}</span>
              <span class="kv-value delivery-count"
                >${this._l("feature_overview.push_poll_count", { push: pushed, poll: polled })}</span
              >
            </div>
          </div>
          <div class="card-actions-inline">
            <ha-button @click=${this._showFeatureOverview}
              >${this._l("feature_overview.show")}</ha-button
            >
          </div>
        </div>
      </ha-card>
    `;
  }

  private _l(key: string, params?: Record<string, string | number>): string {
    return localize(this.hass, key, params);
  }

  private async _handleClearIncidents(): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._l("integration.clear_incidents_title"),
      text: this._l("integration.clear_incidents_text"),
      confirmText: this._l("integration.clear"),
      dismissText: this._l("common.cancel"),
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await clearIncidents(this.hass, this.entryId);
      showToast(this, { message: this._l("integration.incidents_cleared") });
      this._incidents = await getIncidents(this.hass, this.entryId);
    } catch {
      showToast(this, { message: this._l("integration.action_failed") });
    }
  }

  private async _handleClearCache(): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._l("integration.clear_cache_title"),
      text: this._l("integration.clear_cache_text"),
      confirmText: this._l("integration.clear"),
      dismissText: this._l("common.cancel"),
      destructive: true,
    });
    if (!confirmed) return;

    try {
      await clearCache(this.hass, this.entryId);
      showToast(this, { message: this._l("integration.cache_cleared") });
    } catch {
      showToast(this, { message: this._l("integration.action_failed") });
    }
  }

  render() {
    if (!this.entryId) {
      return html`<div class="empty-state">${this._l("device_list.no_entry_selected")}</div>`;
    }

    if (this._loading) {
      return html`<div class="loading">${this._l("common.loading")}</div>`;
    }

    if (this._error) {
      return html`<div class="error">${this._error}</div>`;
    }

    return html`
      ${this._renderHealthCard()} ${this._renderFeaturesCard()} ${this._renderDeviceStatsCard()}
      ${this._renderRadioLevelsCard()} ${this._renderThrottleCard()} ${this._renderIncidentsCard()}
      ${this._renderActionsCard()}
    `;
  }

  private async _loadEntryEntityIds(): Promise<void> {
    this._entryEntityIds = await loadEntryEntityIds(this.hass, this.entryId);
  }

  private _renderRadioLevelsCard() {
    const levels = getRadioLevels(this.hass.states, this._entryEntityIds);
    if (levels.length === 0) return nothing;

    return html`
      <ha-card>
        <div class="card-header">${this._l("integration.radio_levels")}</div>
        <div class="card-content">
          <div class="radio-list">
            ${levels.map(
              (l) => html`
                <div class="radio-row">
                  <ha-icon .icon=${"mdi:radio-tower"} class="radio-icon"></ha-icon>
                  <span class="radio-name">${l.name}</span>
                  <span class="radio-values">
                    ${
                      l.dutyCycle !== null
                        ? html`<span class="level-${dcLevelClass(l.dutyCycle)}"
                            >DC: ${l.dutyCycle}%</span
                          >`
                        : nothing
                    }
                    ${l.dutyCycle !== null && l.carrierSense !== null ? html` · ` : nothing}
                    ${
                      l.carrierSense !== null
                        ? html`<span class="level-${csLevelClass(l.carrierSense)}"
                            >CS: ${l.carrierSense}%</span
                          >`
                        : nothing
                    }
                  </span>
                </div>
              `,
            )}
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderHealthCard() {
    if (!this._health) return nothing;

    return html`
      <ha-card>
        <div class="card-header">${this._l("integration.system_health")}</div>
        <div class="card-content">
          <div class="kv-grid">
            <div class="kv-item">
              <span class="kv-label">${this._l("integration.central_state")}</span>
              <span class="kv-value">${this._health.central_state}</span>
            </div>
            <div class="kv-item">
              <span class="kv-label">${this._l("integration.health_score")}</span>
              <span class="kv-value health-score"
                >${this._formatScore(this._health.overall_health_score)}</span
              >
            </div>
          </div>
        </div>
      </ha-card>
    `;
  }

  private _renderDeviceStatsCard() {
    if (!this._deviceStats) return nothing;
    const stats = this._deviceStats;

    return html`
      <ha-card>
        <div class="card-header">${this._l("integration.device_statistics")}</div>
        <div class="card-content">
          <div class="stat-grid">
            <div class="stat-item">
              <span class="stat-value">${stats.total_devices}</span>
              <span class="stat-label">${this._l("integration.total_devices")}</span>
            </div>
            <div class="stat-item ${stats.unreachable_devices > 0 ? "warning" : ""}">
              <span class="stat-value">${stats.unreachable_devices}</span>
              <span class="stat-label">${this._l("integration.unreachable")}</span>
            </div>
            <div class="stat-item ${stats.firmware_updatable_devices > 0 ? "info" : ""}">
              <span class="stat-value">${stats.firmware_updatable_devices}</span>
              <span class="stat-label">${this._l("integration.firmware_updatable")}</span>
            </div>
          </div>
          ${
            Object.keys(stats.by_interface).length > 1
              ? html`
                  <div class="interface-breakdown">
                    ${Object.entries(stats.by_interface).map(
                      ([iid, data]) => html`
                        <div class="interface-row">
                          <span class="interface-name">${iid}</span>
                          <span class="interface-stats">
                            ${data.total} ${this._l("integration.total_short")}
                            ${
                              data.unreachable > 0
                                ? html`,
                                    <span class="warn-text"
                                      >${data.unreachable}
                                      ${this._l("integration.unreachable_short")}</span
                                    >`
                                : nothing
                            }
                          </span>
                        </div>
                      `,
                    )}
                  </div>
                `
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private _renderThrottleCard() {
    if (!this._throttle || Object.keys(this._throttle).length === 0) return nothing;

    return html`
      <ha-card>
        <div class="card-header">${this._l("integration.command_throttle")}</div>
        <div class="card-content">
          ${Object.entries(this._throttle).map(
            ([iid, stats]) => html`
              <div class="throttle-section">
                <div class="throttle-interface">${iid}</div>
                <div class="kv-grid">
                  <div class="kv-item">
                    <span class="kv-label">${this._l("integration.enabled")}</span>
                    <span class="kv-value"
                      >${stats.is_enabled ? this._l("common.yes") : this._l("common.no")}</span
                    >
                  </div>
                  <div class="kv-item">
                    <span class="kv-label">${this._l("integration.interval")}</span>
                    <span class="kv-value">${stats.interval}s</span>
                  </div>
                  <div class="kv-item">
                    <span class="kv-label">${this._l("integration.queue_size")}</span>
                    <span class="kv-value">${stats.queue_size}</span>
                  </div>
                  <div class="kv-item">
                    <span class="kv-label">${this._l("integration.throttled")}</span>
                    <span class="kv-value">${stats.throttled_count}</span>
                  </div>
                  <div class="kv-item">
                    <span class="kv-label">${this._l("integration.burst_count")}</span>
                    <span class="kv-value">${stats.burst_count}</span>
                  </div>
                </div>
              </div>
            `,
          )}
        </div>
      </ha-card>
    `;
  }

  private _renderIncidentsCard() {
    if (!this._incidents) return nothing;
    const { incidents, summary } = this._incidents;

    return html`
      <ha-card>
        <div class="card-header">
          <span>${this._l("integration.incidents")}</span>
          <span class="badge">${summary.total_incidents}</span>
        </div>
        <div class="card-content">
          ${
            incidents.length === 0
              ? html`<div class="empty-state">${this._l("integration.no_incidents")}</div>`
              : html`
                  <div class="incident-list">
                    ${incidents.map(
                      (inc) => html`
                        <div class="incident-row severity-${inc["severity"] ?? "info"}">
                          <span class="incident-type">${inc["type"]}</span>
                          <span class="incident-message">${inc["message"]}</span>
                          <span class="incident-time"
                            >${this._formatTimestamp(String(inc["timestamp"] ?? ""))}</span
                          >
                        </div>
                      `,
                    )}
                  </div>
                `
          }
          ${
            incidents.length > 0
              ? html`
                  <div class="action-bar">
                    <ha-button class="destructive" @click=${this._handleClearIncidents}>
                      ${this._l("integration.clear_incidents")}
                    </ha-button>
                  </div>
                `
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private _renderActionsCard() {
    return html`
      <ha-card>
        <div class="card-header">${this._l("integration.actions")}</div>
        <div class="card-content">
          <div class="action-buttons">
            <ha-button @click=${this._fetchAll}>${this._l("integration.refresh")}</ha-button>
            <ha-button class="destructive" @click=${this._handleClearCache}>
              ${this._l("integration.clear_cache")}
            </ha-button>
          </div>
        </div>
      </ha-card>
    `;
  }

  private _formatScore(score: number): string {
    const percent = score <= 1 ? score * 100 : score;
    return `${Math.round(percent)}%`;
  }

  private _formatTimestamp(ts: string): string {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleString(this.hass.config.language || "en");
    } catch {
      return ts;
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
        gap: 8px;
      }

      .badge {
        font-size: 12px;
        padding: 2px 8px;
        border-radius: 12px;
        background: var(--primary-color);
        color: #fff;
      }

      .card-actions-inline {
        display: flex;
        justify-content: flex-end;
        margin-top: 12px;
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

      .health-score {
        color: var(--success-color, #4caf50);
      }

      .stat-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
        gap: 16px;
        margin-bottom: 16px;
      }

      .stat-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 12px;
        border-radius: 8px;
        background: var(--secondary-background-color);
      }

      .stat-item.warning {
        background: rgba(var(--rgb-amber, 255, 152, 0), 0.1);
      }

      .stat-item.info {
        background: rgba(var(--rgb-blue, 33, 150, 243), 0.1);
      }

      .stat-value {
        font-size: 28px;
        font-weight: 500;
      }

      .stat-label {
        font-size: 12px;
        color: var(--secondary-text-color);
        text-transform: uppercase;
        margin-top: 4px;
      }

      .interface-breakdown {
        border-top: 1px solid var(--divider-color);
        padding-top: 12px;
      }

      .interface-row {
        display: flex;
        justify-content: space-between;
        padding: 4px 0;
        font-size: 13px;
      }

      .interface-name {
        font-weight: 500;
      }

      .warn-text {
        color: var(--warning-color, #ff9800);
      }

      .throttle-section {
        margin-bottom: 16px;
      }

      .throttle-section:last-child {
        margin-bottom: 0;
      }

      .throttle-interface {
        font-weight: 500;
        font-size: 14px;
        margin-bottom: 8px;
        padding-bottom: 4px;
        border-bottom: 1px solid var(--divider-color);
      }

      .incident-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 400px;
        overflow-y: auto;
      }

      .incident-row {
        display: grid;
        grid-template-columns: auto 1fr auto;
        gap: 12px;
        align-items: center;
        padding: 8px 12px;
        border-radius: 6px;
        font-size: 13px;
        background: var(--secondary-background-color);
      }

      .incident-row.severity-error {
        border-left: 3px solid var(--error-color, #db4437);
      }

      .incident-row.severity-warning {
        border-left: 3px solid var(--warning-color, #ff9800);
      }

      .incident-row.severity-info {
        border-left: 3px solid var(--info-color, #2196f3);
      }

      .incident-type {
        font-weight: 500;
        white-space: nowrap;
      }

      .incident-message {
        color: var(--secondary-text-color);
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .incident-time {
        font-size: 11px;
        color: var(--secondary-text-color);
        white-space: nowrap;
      }

      .radio-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .loom-hint {
        margin: 0;
        color: var(--secondary-text-color);
        line-height: 1.5;
      }

      .radio-row {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        border-radius: 6px;
        background: var(--secondary-background-color);
        font-size: 14px;
      }

      .radio-icon {
        color: var(--secondary-text-color);
        --ha-icon-display-size: 20px;
        flex-shrink: 0;
      }

      .radio-name {
        flex: 1;
        font-weight: 500;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .radio-values {
        flex-shrink: 0;
        font-size: 13px;
        color: var(--secondary-text-color);
      }

      .level-warning {
        color: var(--warning-color, #ff9800);
        font-weight: 500;
      }

      .level-error {
        color: var(--error-color, #db4437);
        font-weight: 500;
      }

      .action-buttons {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      .destructive {
        --ha-button-color: var(--error-color, #db4437);
      }

      @media (max-width: 600px) {
        .stat-grid {
          grid-template-columns: repeat(3, 1fr);
        }

        .incident-row {
          grid-template-columns: 1fr;
          gap: 4px;
        }

        .kv-grid {
          grid-template-columns: 1fr 1fr;
        }
      }
    `,
  ];
}
