import { LitElement, html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import {
  deleteFirmwareFile,
  downloadFirmwareOffer,
  errorMessage,
  getFirmwareChangelog,
  listFirmwareFiles,
  listFirmwareOffers,
  uploadFirmwareFile,
} from "@hmip/panel-api";
import type { FirmwareFile, FirmwareFileChange, FirmwareOffer } from "@hmip/panel-api";
import { safeCustomElement } from "../safe-element";
import { sharedStyles } from "../styles";
import { localize } from "../localize";
import { showConfirmationDialog, showToast } from "../ha-helpers";
import type { HomeAssistant } from "../types";

/** The refusals that name their reason, as error codes of the commands. */
const REASONS: ReadonlySet<string> = new Set([
  "not_an_archive",
  "no_info",
  "no_firmware",
  "too_large",
  "needs_newer_system",
  "refused_by_system",
  "source_unavailable",
]);

/** What the view is waiting for; one change at a time, as on the CCU. */
type Busy = "" | "upload" | "search" | `delete:${string}` | `download:${string}`;

/**
 * The device firmware files a CCU stores: list, upload, delete, changelog, and
 * newer ones from eQ-3. Shown for every entry whose backend offers them
 * (`UserPermissions.firmware_files`).
 */
@safeCustomElement("hm-firmware-files")
export class HmFirmwareFiles extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property() public entryId = "";

  @state() private _files: FirmwareFile[] = [];
  @state() private _loading = true;
  @state() private _error = "";
  @state() private _busy: Busy = "";
  @state() private _offers: FirmwareOffer[] | null = null;
  @state() private _changelogId = "";
  @state() private _changelog: string | null = null;

  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has("entryId") && this.entryId) {
      this._offers = null;
      this._changelogId = "";
      this._fetch();
    }
  }

  private _l(key: string, params?: Record<string, string | number>): string {
    return localize(this.hass, `firmware_files.${key}`, params);
  }

  private async _fetch(): Promise<void> {
    const entryId = this.entryId;
    this._loading = true;
    this._error = "";
    try {
      const files = await listFirmwareFiles(this.hass, entryId);
      if (entryId !== this.entryId) return;
      this._files = files.sort((a, b) => a.name.localeCompare(b.name));
    } catch (err) {
      if (entryId !== this.entryId) return;
      this._files = [];
      this._error = this._reason(err);
    }
    this._loading = false;
  }

  /** The localized reason of a refusal, or the message as sent. */
  private _reason(err: unknown): string {
    const { code, translation_placeholders: placeholders } = (err ?? {}) as {
      code?: unknown;
      translation_placeholders?: { min_system_version?: string } | null;
    };
    if (typeof code !== "string" || !REASONS.has(code)) return errorMessage(err);
    return this._l(`errors.${code}`, { version: placeholders?.min_system_version ?? "?" });
  }

  /** Run one change, then show its outcome and the new list. */
  private async _change(
    busy: Busy,
    run: () => Promise<FirmwareFileChange>,
    success: "stored" | "deleted",
  ): Promise<void> {
    if (this._busy) return;
    const entryId = this.entryId;
    this._busy = busy;
    try {
      const { file, refresh_failed: failed } = await run();
      let message = this._l(success, { name: file.name, version: file.version });
      if (failed.length) {
        message += ` ${this._l("refresh_failed", { interfaces: failed.join(", ") })}`;
      }
      showToast(this, { message });
      if (entryId !== this.entryId) return;
      if (this._changelogId === file.id) this._changelogId = "";
      this._offers =
        this._offers?.map((offer) =>
          offer.name.toLowerCase() === file.name.toLowerCase()
            ? { ...offer, stored: success === "stored" && offer.version === file.version }
            : offer,
        ) ?? null;
      await this._fetch();
    } catch (err) {
      showToast(this, { message: this._reason(err), duration: 10000 });
    } finally {
      this._busy = "";
    }
  }

  private _pickFile(): void {
    this.renderRoot.querySelector<HTMLInputElement>("input[type=file]")!.click();
  }

  private async _handleFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    // Reset, so that choosing the same file again is a change.
    input.value = "";
    if (!file) return;
    await this._change("upload", () => uploadFirmwareFile(this.hass, this.entryId, file), "stored");
  }

  private async _handleDelete(file: FirmwareFile): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._l("delete_title"),
      text: this._l("delete_text", { name: file.name, version: file.version }),
      confirmText: this._l("delete"),
      dismissText: localize(this.hass, "common.cancel"),
      destructive: true,
    });
    if (!confirmed) return;
    await this._change(
      `delete:${file.id}`,
      () => deleteFirmwareFile(this.hass, this.entryId, file.id),
      "deleted",
    );
  }

  private async _handleSearch(): Promise<void> {
    if (this._busy) return;
    const entryId = this.entryId;
    this._busy = "search";
    try {
      const offers = await listFirmwareOffers(this.hass, entryId);
      if (entryId === this.entryId) this._offers = offers;
    } catch (err) {
      showToast(this, { message: this._reason(err), duration: 10000 });
    } finally {
      this._busy = "";
    }
  }

  private async _toggleChangelog(file: FirmwareFile): Promise<void> {
    if (this._changelogId === file.id) {
      this._changelogId = "";
      return;
    }
    this._changelogId = file.id;
    this._changelog = null;
    let text: string;
    try {
      text =
        (await getFirmwareChangelog(this.hass, this.entryId, file.id)) || this._l("no_changelog");
    } catch (err) {
      text = this._reason(err);
    }
    if (this._changelogId === file.id) this._changelog = text;
  }

  render() {
    if (!this.entryId) {
      return html`<div class="empty-state">
        ${localize(this.hass, "device_list.no_entry_selected")}
      </div>`;
    }
    return html`
      <ha-card>
        <div class="card-header">
          <span>${this._l("title")}</span>
          <input type="file" accept=".tgz,.tar.gz,.gz" hidden @change=${this._handleFile} />
          <ha-button class="upload" .disabled=${this._busy !== ""} @click=${this._pickFile}>
            ${this._l(this._busy === "upload" ? "uploading" : "upload")}
          </ha-button>
        </div>
        <div class="card-content">
          <p class="hint">${this._l("description")}</p>
          ${this._renderFiles()}
        </div>
      </ha-card>
      <ha-card>
        <div class="card-header">
          <span>${this._l("offers_title")}</span>
          <ha-button class="search" .disabled=${this._busy !== ""} @click=${this._handleSearch}>
            ${this._l(this._busy === "search" ? "searching" : "search")}
          </ha-button>
        </div>
        <div class="card-content">
          <p class="hint">${this._l("offers_description")}</p>
          ${this._renderOffers()}
        </div>
      </ha-card>
    `;
  }

  private _renderFiles() {
    if (this._error) {
      return html`<div class="error" role="alert">${this._error}</div>
        <ha-button class="retry" @click=${this._fetch}>
          ${localize(this.hass, "common.retry")}
        </ha-button>`;
    }
    // A reload after a change keeps the list in place.
    if (this._loading && this._files.length === 0) {
      return html`<div class="loading">${localize(this.hass, "common.loading")}</div>`;
    }
    if (this._files.length === 0) {
      return html`<div class="empty-state">${this._l("empty")}</div>`;
    }
    return html`
      <div class="table-wrap">
        <table class="files">
          <thead>
            <tr>
              <th>${this._l("device_type")}</th>
              <th>${this._l("version")}</th>
              <th>${this._l("min_system_version")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${this._files.map(
              (file) => html`
                <tr data-id=${file.id}>
                  <td>${file.name}</td>
                  <td>${file.version}</td>
                  <td>${file.min_system_version ?? "—"}</td>
                  <td class="actions">
                    <ha-button
                      class="changelog-button"
                      aria-expanded=${this._changelogId === file.id ? "true" : "false"}
                      @click=${() => this._toggleChangelog(file)}
                    >
                      ${this._l("changelog")}
                    </ha-button>
                    <ha-button
                      class="destructive"
                      .disabled=${this._busy !== ""}
                      @click=${() => this._handleDelete(file)}
                    >
                      ${this._l(this._busy === `delete:${file.id}` ? "deleting" : "delete")}
                    </ha-button>
                  </td>
                </tr>
                ${
                  this._changelogId === file.id
                    ? html`<tr class="changelog-row">
                        <td colspan="4">
                          <pre>${this._changelog ?? localize(this.hass, "common.loading")}</pre>
                        </td>
                      </tr>`
                    : nothing
                }
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
  }

  private _renderOffers() {
    if (this._offers === null) return nothing;
    if (this._offers.length === 0) {
      return html`<div class="empty-state">${this._l("no_offers")}</div>`;
    }
    return html`
      <div class="table-wrap">
        <table class="offers">
          <thead>
            <tr>
              <th>${this._l("device_type")}</th>
              <th>${this._l("installed_version")}</th>
              <th>${this._l("version")}</th>
              <th>${this._l("devices")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${this._offers.map(
              (offer) => html`
                <tr data-name=${offer.name}>
                  <td>${offer.name}</td>
                  <td>${offer.installed_version}</td>
                  <td>${offer.version}</td>
                  <td>${offer.device_count}</td>
                  <td class="actions">
                    ${
                      offer.stored
                        ? html`<span class="badge success">${this._l("already_stored")}</span>`
                        : html`<ha-button
                            .disabled=${this._busy !== ""}
                            @click=${() =>
                              this._change(
                                `download:${offer.name}`,
                                () => downloadFirmwareOffer(this.hass, this.entryId, offer.name),
                                "stored",
                              )}
                          >
                            ${this._l(
                              this._busy === `download:${offer.name}` ? "fetching" : "fetch",
                            )}
                          </ha-button>`
                    }
                  </td>
                </tr>
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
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
        gap: 8px;
        flex-wrap: wrap;
      }

      .hint {
        margin: 0 0 12px;
        font-size: 14px;
        color: var(--secondary-text-color);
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
        border-bottom: 1px solid var(--divider-color);
      }

      th {
        font-weight: 500;
        color: var(--secondary-text-color);
      }

      .actions {
        text-align: right;
        white-space: nowrap;
      }

      pre {
        margin: 0;
        max-height: 320px;
        overflow: auto;
        white-space: pre-wrap;
        font-family: inherit;
        font-size: 13px;
      }

      .destructive {
        --ha-button-color: var(--error-color, #db4437);
      }

      @media (max-width: 600px) {
        .actions {
          white-space: normal;
        }

        .card-content {
          padding: 0 8px 12px;
        }

        th,
        td {
          padding: 6px 4px;
          font-size: 13px;
        }
      }
    `,
  ];
}
