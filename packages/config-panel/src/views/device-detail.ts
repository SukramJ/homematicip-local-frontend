import { LitElement, html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { safeCustomElement } from "../safe-element";
import { sharedStyles } from "../styles";
import {
  listDevices,
  getDeviceIconUrl,
  exportParamset,
  importParamset,
  listScheduleDevices,
  LINKABLE_INTERFACES,
} from "../api";
import { localize } from "../localize";
import { showConfirmationDialog, showToast } from "../ha-helpers";
import type { HomeAssistant, DeviceInfo, ChannelInfo, MaintenanceData } from "../types";
import { errorMessage } from "@hmip/panel-api";
import { ImportFileTooLargeError, readImportFile } from "@hmip/schedule-core";

/** The values an exported channel configuration holds; throws when it holds none. */
function importedValues(jsonData: string): [parameter: string, value: unknown][] {
  const { values } = JSON.parse(jsonData) as { values?: unknown };
  if (typeof values !== "object" || values === null || Array.isArray(values)) {
    throw new Error("The file holds no channel configuration");
  }
  return Object.entries(values);
}

@safeCustomElement("hm-device-detail")
export class HmDeviceDetail extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property() public entryId = "";
  @property() public interfaceId = "";
  @property() public deviceAddress = "";
  /** Whether the user may write channel configurations. */
  @property({ type: Boolean }) public editable = true;

  @state() private _device: DeviceInfo | null = null;
  @state() private _hasSchedule = false;
  @state() private _loading = true;
  @state() private _error = "";

  updated(changedProps: Map<string, unknown>): void {
    if (
      (changedProps.has("entryId") || changedProps.has("deviceAddress")) &&
      this.entryId &&
      this.deviceAddress
    ) {
      this._fetchDevice();
    }
    if (changedProps.has("hass") && this.hass) {
      this.classList.toggle("dark-theme", this.hass.themes?.darkMode ?? false);
    }
  }

  private async _fetchDevice(): Promise<void> {
    this._loading = true;
    this._error = "";
    try {
      const [devices, scheduleDevices] = await Promise.all([
        listDevices(this.hass, this.entryId),
        listScheduleDevices(this.hass, this.entryId).catch(() => []),
      ]);
      this._device = devices.find((d) => d.address === this.deviceAddress) ?? null;
      this._hasSchedule = scheduleDevices.some((sd) => sd.address === this.deviceAddress);
    } catch (err) {
      this._error = errorMessage(err);
    } finally {
      this._loading = false;
    }
  }

  private _l(key: string, params?: Record<string, string | number>): string {
    return localize(this.hass, key, params);
  }

  private _handleBack(): void {
    this.dispatchEvent(new CustomEvent("back", { bubbles: true, composed: true }));
  }

  private _handleChannelClick(channel: ChannelInfo): void {
    this.dispatchEvent(
      new CustomEvent("channel-selected", {
        detail: {
          channel: channel.address,
          interfaceId: this.interfaceId,
          channelType: channel.channel_type,
          paramsetKey: "MASTER",
          deviceName: this._device?.name || this.deviceAddress,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _handleShowHistory(): void {
    this.dispatchEvent(
      new CustomEvent("show-history", {
        detail: { device: this.deviceAddress },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _handleShowLinks(): void {
    this.dispatchEvent(
      new CustomEvent("show-links", {
        detail: {
          device: this.deviceAddress,
          interfaceId: this.interfaceId,
          deviceName: this._device?.name || this.deviceAddress,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _handleShowSchedules(): void {
    this.dispatchEvent(
      new CustomEvent("show-schedules", {
        detail: {
          device: this.deviceAddress,
          interfaceId: this.interfaceId,
          deviceName: this._device?.name || this.deviceAddress,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async _handleExport(channel: ChannelInfo): Promise<void> {
    try {
      const result = await exportParamset(
        this.hass,
        this.entryId,
        this.interfaceId,
        channel.address,
        "MASTER",
      );
      const blob = new Blob([result.json_data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${channel.address.replace(/:/g, "_")}_MASTER.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(this, { message: this._l("device_detail.export_success") });
    } catch {
      showToast(this, { message: this._l("device_detail.export_failed") });
    }
  }

  private async _handleImport(channel: ChannelInfo): Promise<void> {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const jsonData = await readImportFile(file);
        const values = importedValues(jsonData);
        const confirmed = await showConfirmationDialog(this, {
          title: this._l("device_detail.import_confirm_title"),
          text: [
            this._l("device_detail.import_confirm_text", {
              channel: channel.address,
              count: values.length,
            }),
            values.map(([id, value]) => `${id}: ${JSON.stringify(value)}`).join("\n"),
          ].join("\n\n"),
          confirmText: this._l("device_detail.import"),
          dismissText: this._l("common.cancel"),
        });
        if (!confirmed) return;

        const result = await importParamset(
          this.hass,
          this.entryId,
          this.interfaceId,
          channel.address,
          jsonData,
          "MASTER",
        );
        if (result.success) {
          showToast(this, { message: this._l("device_detail.import_success") });
        } else {
          showToast(this, { message: this._l("device_detail.import_validation_failed") });
        }
      } catch (err) {
        showToast(this, {
          message:
            err instanceof ImportFileTooLargeError
              ? this._l("common.file_too_large")
              : this._l("device_detail.import_failed"),
        });
      }
    };
    input.click();
  }

  private async _copyToClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      showToast(this, { message: this._l("device_detail.copied") });
    } catch {
      showToast(this, { message: this._l("device_detail.copy_failed") });
    }
  }

  private _isVirtualChannel(channel: ChannelInfo): boolean {
    const channelNo = parseInt(channel.address.split(":").pop() ?? "0");
    return channelNo >= 50;
  }

  private _isWeekProgramChannel(channel: ChannelInfo): boolean {
    return channel.channel_type.endsWith("WEEK_PROFILE");
  }

  private _handleIconError(e: Event): void {
    (e.target as HTMLImageElement).style.display = "none";
  }

  render() {
    if (this._loading) {
      return html`<div class="loading">${this._l("common.loading")}</div>`;
    }
    if (this._error) {
      return html`<div class="error">
        ${this._error}
        <br />
        <ha-button outlined @click=${this._fetchDevice}> ${this._l("common.retry")} </ha-button>
      </div>`;
    }
    if (!this._device) {
      return html`<div class="empty-state">${this._l("device_detail.not_found")}</div>`;
    }

    const device = this._device;
    const deviceChannel = device.channels.find((c) => !c.address.includes(":"));
    const ch0 = device.channels.find((c) => c.address.endsWith(":0"));
    const otherChannels = device.channels
      .filter((c) => c.address.includes(":") && !c.address.endsWith(":0"))
      .sort((a, b) => {
        const aNo = parseInt(a.address.split(":").pop() ?? "0", 10);
        const bNo = parseInt(b.address.split(":").pop() ?? "0", 10);
        return aNo - bNo;
      });

    return html`
      <ha-icon-button
        class="back-button"
        .path=${"M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z"}
        @click=${this._handleBack}
        .label=${this._l("common.back")}
      ></ha-icon-button>

      <div class="device-header">
        ${device.device_icon
          ? html`<img
              class="device-icon"
              src=${getDeviceIconUrl(this.entryId, device.device_icon)}
              alt=""
              @error=${this._handleIconError}
            />`
          : nothing}
        <div class="device-header-text">
          <h2>${device.model} — ${device.name}</h2>
          <div class="device-info">
            ${this._l("device_detail.address")}: ${device.address}
            <ha-icon-button
              class="copy-btn"
              .path=${"M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z"}
              @click=${() => this._copyToClipboard(device.address)}
              .label=${this._l("device_detail.copy")}
            ></ha-icon-button>
            | ${this._l("device_detail.firmware")}: ${device.firmware}
            <ha-icon-button
              class="copy-btn"
              .path=${"M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z"}
              @click=${() => this._copyToClipboard(device.firmware)}
              .label=${this._l("device_detail.copy")}
            ></ha-icon-button>
          </div>
        </div>
        <div class="header-actions">
          ${LINKABLE_INTERFACES.has(device.interface)
            ? html`
                <ha-button outlined @click=${this._handleShowLinks}>
                  ${this._l("device_detail.show_links")}
                </ha-button>
              `
            : nothing}
          ${this._hasSchedule
            ? html`
                <ha-button outlined @click=${this._handleShowSchedules}>
                  ${this._l("device_detail.show_schedules")}
                </ha-button>
              `
            : nothing}
          <ha-button outlined @click=${this._handleShowHistory}>
            ${this._l("device_detail.show_history")}
          </ha-button>
        </div>
      </div>

      ${deviceChannel ? this._renderDeviceChannel(deviceChannel) : nothing}
      ${ch0 ? this._renderMaintenanceChannel(ch0, device.maintenance) : nothing}
      ${otherChannels.map((ch) => this._renderChannel(ch))}
    `;
  }

  private _renderImportButton(channel: ChannelInfo) {
    if (!this.editable) return nothing;
    return html`
      <ha-icon-button
        data-action="import"
        .path=${"M9,16V10H5L12,3L19,10H15V16H9M5,20V18H19V20H5Z"}
        @click=${() => this._handleImport(channel)}
        .label=${this._l("device_detail.import")}
      ></ha-icon-button>
    `;
  }

  private _renderDeviceChannel(channel: ChannelInfo) {
    const hasMaster = channel.paramset_keys.includes("MASTER");
    if (!hasMaster) return nothing;

    return html`
      <div class="channel-card device-channel">
        <div class="channel-header">
          ${this._l("device_detail.device_config")}: ${channel.channel_type_label}
        </div>
        <div class="channel-actions">
          <ha-button outlined @click=${() => this._handleChannelClick(channel)}>
            <ha-icon slot="icon" .icon=${"mdi:cog"}></ha-icon>
            ${this._l("device_detail.configure_master")}
          </ha-button>
          <ha-icon-button
            .path=${"M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z"}
            @click=${() => this._handleExport(channel)}
            .label=${this._l("device_detail.export")}
          ></ha-icon-button>
          ${this._renderImportButton(channel)}
        </div>
      </div>
    `;
  }

  private _renderMaintenanceChannel(channel: ChannelInfo, maintenance: MaintenanceData) {
    const hasStatus = maintenance && Object.keys(maintenance).length > 0;
    const hasMaster = channel.paramset_keys.includes("MASTER");
    if (!hasStatus && !hasMaster) return nothing;

    return html`
      <div class="channel-card maintenance">
        <div class="channel-header">
          ${this._l("device_detail.channel")} 0: ${channel.channel_type_label}
        </div>
        ${hasStatus ? this._renderStatusSummary(maintenance) : nothing}
        ${hasMaster
          ? html`
              <div class="channel-actions">
                <ha-button outlined @click=${() => this._handleChannelClick(channel)}>
                  <ha-icon slot="icon" .icon=${"mdi:cog"}></ha-icon>
                  ${this._l("device_detail.configure_master")}
                </ha-button>
                <ha-icon-button
                  .path=${"M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z"}
                  @click=${() => this._handleExport(channel)}
                  .label=${this._l("device_detail.export")}
                ></ha-icon-button>
                ${this._renderImportButton(channel)}
              </div>
            `
          : nothing}
      </div>
    `;
  }

  private _renderStatusSummary(m: MaintenanceData) {
    const items: { label: string; value: string; icon: string }[] = [];

    if (m.rssi_device !== undefined) {
      items.push({
        label: this._l("device_detail.rssi_device"),
        value: `${m.rssi_device} dBm`,
        icon: "mdi:signal",
      });
    }
    items.push({
      label: this._l("device_detail.rssi_peer"),
      value: m.rssi_peer != null ? `${m.rssi_peer} dBm` : "—",
      icon: "mdi:signal",
    });
    if (m.dutycycle !== undefined) {
      items.push({
        label: this._l("device_detail.dutycycle"),
        value: m.dutycycle ? this._l("device_detail.yes") : this._l("device_detail.no"),
        icon: "mdi:timer-outline",
      });
    }
    if (m.low_bat !== undefined) {
      items.push({
        label: this._l("device_detail.low_bat"),
        value: m.low_bat ? this._l("device_detail.yes") : this._l("device_detail.no"),
        icon: "mdi:battery-alert",
      });
    }
    if (m.unreach !== undefined) {
      items.push({
        label: this._l("device_detail.unreach"),
        value: m.unreach ? this._l("device_detail.no") : this._l("device_detail.yes"),
        icon: m.unreach ? "mdi:close-circle" : "mdi:check-circle",
      });
    }
    if (m.config_pending !== undefined) {
      items.push({
        label: this._l("device_detail.config_pending_label"),
        value: m.config_pending ? this._l("device_detail.yes") : this._l("device_detail.no"),
        icon: "mdi:information-outline",
      });
    }

    if (items.length === 0) return nothing;

    return html`
      <div class="status-grid">
        ${items.map(
          (item) => html`
            <div class="status-item">
              <ha-icon class="status-icon" .icon=${item.icon}></ha-icon>
              <span>${item.label}: ${item.value}</span>
            </div>
          `,
        )}
      </div>
    `;
  }

  private _renderChannel(channel: ChannelInfo) {
    const channelNo = channel.address.split(":").pop() ?? "";
    const hasMaster = channel.paramset_keys.includes("MASTER");
    const isVirtual = this._isVirtualChannel(channel);
    const isWeekProgram = this._isWeekProgramChannel(channel);

    if (isWeekProgram && this._hasSchedule) {
      return this._renderWeekProgramChannel(channel, channelNo, isVirtual);
    }

    return html`
      <div class="channel-card ${isVirtual ? "virtual" : ""}">
        <div class="channel-header">
          ${this._l("device_detail.channel")} ${channelNo}: ${channel.channel_type_label}
          ${isVirtual
            ? html`<span class="virtual-badge">${this._l("device_detail.virtual")}</span>`
            : nothing}
        </div>
        ${hasMaster
          ? html`
              <div class="channel-actions">
                <ha-button outlined @click=${() => this._handleChannelClick(channel)}>
                  <ha-icon slot="icon" .icon=${"mdi:cog"}></ha-icon>
                  ${this._l("device_detail.configure_master")}
                </ha-button>
                <ha-icon-button
                  .path=${"M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z"}
                  @click=${() => this._handleExport(channel)}
                  .label=${this._l("device_detail.export")}
                ></ha-icon-button>
                ${this._renderImportButton(channel)}
              </div>
            `
          : html`
              <div class="channel-no-config">${this._l("device_detail.no_master_config")}</div>
            `}
      </div>
    `;
  }

  private _renderWeekProgramChannel(channel: ChannelInfo, channelNo: string, isVirtual: boolean) {
    return html`
      <div class="channel-card week-program ${isVirtual ? "virtual" : ""}">
        <div class="channel-header">
          ${this._l("device_detail.channel")} ${channelNo}: ${channel.channel_type_label}
          ${isVirtual
            ? html`<span class="virtual-badge">${this._l("device_detail.virtual")}</span>`
            : nothing}
        </div>
        <div class="channel-actions">
          <ha-button outlined @click=${this._handleShowSchedules}>
            <ha-icon slot="icon" .icon=${"mdi:calendar-clock"}></ha-icon>
            ${this._l("device_detail.edit_schedule")}
          </ha-button>
          <span class="schedule-hint">${this._l("device_detail.schedule_channel_hint")}</span>
        </div>
      </div>
    `;
  }

  static styles = [
    sharedStyles,
    css`
      .back-button {
        margin-bottom: 8px;
      }

      .device-header {
        display: flex;
        align-items: flex-start;
        gap: 16px;
        margin-bottom: 16px;
        flex-wrap: wrap;
      }

      .device-icon {
        height: 48px;
        width: 48px;
        object-fit: contain;
        flex-shrink: 0;
      }

      :host(.dark-theme) .device-icon {
        filter: invert(1) hue-rotate(180deg);
      }

      .device-header-text {
        flex: 1;
        min-width: 0;
      }

      .device-header-text h2 {
        margin: 8px 0 4px;
        font-size: 20px;
        font-weight: 400;
      }

      .header-actions {
        display: flex;
        gap: 8px;
        margin-top: 8px;
        flex-wrap: wrap;
      }

      .channel-card {
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 8px;
        margin-bottom: 12px;
        overflow: hidden;
      }

      .channel-card.device-channel {
        border-color: var(--primary-color, #03a9f4);
      }

      .channel-card.maintenance {
        border-color: var(--primary-color, #03a9f4);
      }

      .channel-header {
        font-size: 14px;
        font-weight: 500;
        padding: 12px 16px;
        background: var(--secondary-background-color, #fafafa);
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
      }

      .channel-actions {
        padding: 8px 16px;
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }

      .channel-no-config {
        padding: 8px 16px;
        color: var(--secondary-text-color);
        font-size: 13px;
      }

      .status-icon {
        --ha-icon-display-size: 20px;
        color: var(--secondary-text-color);
      }

      .copy-btn {
        --ha-icon-button-size: 28px;
        --ha-icon-button-icon-size: 16px;
        color: var(--secondary-text-color);
        vertical-align: middle;
      }

      .channel-card.week-program {
        border-color: var(--secondary-text-color, #888);
        opacity: 0.8;
      }

      .schedule-hint {
        color: var(--secondary-text-color);
        font-size: 13px;
        font-style: italic;
      }

      .channel-card.virtual {
        border-style: dashed;
      }

      .virtual-badge {
        display: inline-block;
        font-size: 11px;
        padding: 1px 8px;
        border-radius: 12px;
        background: var(--secondary-text-color, #888);
        color: #fff;
        margin-left: 8px;
        vertical-align: middle;
        font-weight: 400;
      }
    `,
  ];
}
