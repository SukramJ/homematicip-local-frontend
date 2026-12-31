import { LitElement, html, css, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { safeCustomElement } from "../safe-element";
import { sharedStyles } from "../styles";
import {
  getFormSchema,
  getDeviceIconUrl,
  putParamset,
  sessionOpen,
  sessionSet,
  sessionDiscard,
} from "../api";
import { localize } from "../localize";
import { showConfirmationDialog, showToast } from "../ha-helpers";
import { UnsavedGuard } from "../unsaved-guard";
import "../components/config-form";
import { formatParameterValue } from "../components/form-parameter";
import type { HomeAssistant, FormSchema } from "../types";
import { errorMessage } from "@hmip/panel-api";
import { UndoRedoHistory } from "@hmip/schedule-core";

/** Steps the undo button goes back at most. */
const MAX_UNDO_STEPS = 500;

/** The paramset the view edits, fixed when an action starts. */
interface ParamsetTarget {
  entryId: string;
  interfaceId: string;
  channelAddress: string;
  paramsetKey: string;
}

@safeCustomElement("hm-channel-config")
export class HmChannelConfig extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @property() public entryId = "";
  @property() public interfaceId = "";
  @property() public channelAddress = "";
  @property() public channelType = "";
  @property() public paramsetKey = "MASTER";
  @property() public deviceName = "";
  @property({ type: Boolean }) public editable = true;

  @state() private _schema: FormSchema | null = null;
  @state() private _pendingChanges: Map<string, unknown> = new Map();
  @state() private _loading = true;
  @state() private _saving = false;
  @state() private _error = "";
  @state() private _validationErrors: Record<string, string> = {};
  @state() private _expertMode = false;

  // `_pendingChanges` is the only record of what will be written. The session on
  // the integration's side only validates it, cross-parameter rules included.
  private _history = new UndoRedoHistory<Map<string, unknown>>(MAX_UNDO_STEPS);
  @state() private _canUndo = false;
  @state() private _canRedo = false;
  private _sessionActive = false;
  private _sessionQueue: Promise<void> = Promise.resolve();
  private _sessionTask = 0;

  // Guards the HA sidebar / browser reload; the back button prompts on its own.
  private _unsavedGuard = new UnsavedGuard(this, {
    isDirty: () => this._isDirty,
    promptDiscard: () => this._promptDiscard(),
  });

  updated(changedProps: Map<string, unknown>): void {
    if (
      (changedProps.has("channelAddress") || changedProps.has("entryId")) &&
      this.entryId &&
      this.channelAddress
    ) {
      this._fetchSchema();
    }
    if (changedProps.has("hass") && this.hass) {
      this.classList.toggle("dark-theme", this.hass.themes?.darkMode ?? false);
    }
  }

  private async _fetchSchema(): Promise<void> {
    this._loading = true;
    this._error = "";
    this._resetChanges();
    this._sessionTask++; // Answers still on their way belong to the previous values.
    this._sessionActive = false;
    try {
      this._schema = await getFormSchema(
        this.hass,
        this.entryId,
        this.interfaceId,
        this.channelAddress,
        this.channelType,
        this.paramsetKey,
      );
      await sessionOpen(
        this.hass,
        this.entryId,
        this.interfaceId,
        this.channelAddress,
        this.paramsetKey,
      );
      this._sessionActive = true;
    } catch (err) {
      this._error = errorMessage(err);
    } finally {
      this._loading = false;
    }
  }

  private _l(key: string, params?: Record<string, string | number>): string {
    return localize(this.hass, key, params);
  }

  private get _isDirty(): boolean {
    return this._pendingChanges.size > 0;
  }

  private get _target(): ParamsetTarget {
    const { entryId, interfaceId, channelAddress, paramsetKey } = this;
    return { entryId, interfaceId, channelAddress, paramsetKey };
  }

  private _resetChanges(): void {
    this._history.clear();
    this._history.push(new Map());
    this._showChanges(new Map());
    this._validationErrors = {};
  }

  /** Show `changes` as the pending ones, without adding an undo step. */
  private _showChanges(changes: Map<string, unknown>): void {
    this._pendingChanges = changes;
    this._canUndo = this._history.canUndo;
    this._canRedo = this._history.canRedo;
  }

  private _applyChanges(changes: Map<string, unknown>): void {
    this._history.push(changes);
    this._showChanges(changes);
  }

  private _handleValueChanged(e: CustomEvent): void {
    const { parameterId, value, currentValue } = e.detail;
    const shown = this._pendingChanges.has(parameterId)
      ? this._pendingChanges.get(parameterId)
      : currentValue;
    if (value === shown) return;

    const changes = new Map(this._pendingChanges);
    if (value === currentValue) {
      changes.delete(parameterId);
    } else {
      changes.set(parameterId, value);
    }
    this._applyChanges(changes);
    this._validate([parameterId, value]);
  }

  /**
   * Open a fresh session holding exactly `changes` and return its validation
   * errors. Rejects when the integration does not offer a session.
   */
  private async _replaySession(
    target: ParamsetTarget,
    changes: Map<string, unknown>,
  ): Promise<Record<string, string>> {
    const { entryId, interfaceId, channelAddress, paramsetKey } = target;
    await sessionOpen(this.hass, entryId, interfaceId, channelAddress, paramsetKey);
    let errors: Record<string, string> = {};
    for (const [parameter, value] of changes) {
      const state = await sessionSet(
        this.hass,
        entryId,
        channelAddress,
        parameter,
        value,
        paramsetKey,
      );
      errors = state.validation_errors;
    }
    return errors;
  }

  /**
   * Validate the pending changes. A single `edit` goes into the open session;
   * everything else, and an edit the session does not take, replays all of them.
   * The calls run one after another, and only the newest one's answer is shown.
   */
  private _validate(edit?: [parameter: string, value: unknown]): void {
    const task = ++this._sessionTask;
    const target = this._target;
    const changes = this._pendingChanges;
    this._sessionQueue = this._sessionQueue.then(async () => {
      let errors: Record<string, string> | undefined;
      if (edit && this._sessionActive) {
        try {
          const state = await sessionSet(
            this.hass,
            target.entryId,
            target.channelAddress,
            edit[0],
            edit[1],
            target.paramsetKey,
          );
          errors = state.validation_errors;
        } catch {
          // The integration no longer has the session: open a new one below.
        }
      }
      if (!errors) {
        // A newer call replays its own, later state.
        if (task !== this._sessionTask) {
          this._sessionActive = false;
          return;
        }
        try {
          errors = await this._replaySession(target, changes);
          this._sessionActive = true;
        } catch {
          // Without a session the values are validated when they are saved.
          this._sessionActive = false;
          errors = {};
        }
      }
      if (task === this._sessionTask) this._validationErrors = errors;
    });
  }

  private _handleUndo(): void {
    const changes = this._history.undo();
    if (!changes) return;
    this._showChanges(changes);
    this._validate();
  }

  private _handleRedo(): void {
    const changes = this._history.redo();
    if (!changes) return;
    this._showChanges(changes);
    this._validate();
  }

  private _handleDiscard(): void {
    this._resetChanges();
    this._validate();
  }

  private _handleResetDefaults(): void {
    if (!this._schema) return;
    const changes = new Map<string, unknown>();
    for (const section of this._schema.sections) {
      for (const param of section.parameters) {
        if (
          param.writable &&
          param.default !== undefined &&
          param.default !== param.current_value
        ) {
          changes.set(param.id, param.default);
        }
      }
    }
    this._applyChanges(changes);
    this._validate();
  }

  private async _handleSave(): Promise<void> {
    if (!this._isDirty || this._saving) return;

    // Exactly these values are listed, validated and written.
    const changes = this._pendingChanges;
    const target = this._target;
    const changeSummary = [...changes.entries()]
      .map(([key, value]) => {
        const param = this._findParameter(key);
        const label = param?.label ?? key;
        const oldDisplay = param
          ? formatParameterValue(this.hass, param, param.current_value)
          : "?";
        const newDisplay = param ? formatParameterValue(this.hass, param, value) : String(value);
        return `${label}: ${oldDisplay} \u2192 ${newDisplay}`;
      })
      .join("\n");

    const confirmed = await showConfirmationDialog(this, {
      title: this._l("channel_config.confirm_save_title"),
      text: `${this._l("channel_config.confirm_save_text", { count: changes.size })}\n\n${changeSummary}`,
      confirmText: this._l("common.save"),
      dismissText: this._l("common.cancel"),
    });
    if (!confirmed) return;

    this._saving = true;
    this._validationErrors = {};

    try {
      const errors = await this._validateForSave(target, changes);
      if (Object.keys(errors).length > 0) {
        this._validationErrors = errors;
        showToast(this, { message: this._l("channel_config.validation_failed") });
        return;
      }

      const result = await putParamset(
        this.hass,
        target.entryId,
        target.interfaceId,
        target.channelAddress,
        Object.fromEntries(changes),
        target.paramsetKey,
      );
      if (result.success) {
        showToast(this, { message: this._l("channel_config.save_success") });
        await this._fetchSchema();
      } else if (Object.keys(result.validation_errors).length > 0) {
        this._validationErrors = result.validation_errors;
        showToast(this, { message: this._l("channel_config.validation_failed") });
      } else {
        showToast(this, { message: this._l("channel_config.save_failed") });
      }
    } catch (err) {
      this._error = errorMessage(err);
      showToast(this, { message: this._l("channel_config.save_failed") });
    } finally {
      this._saving = false;
    }
  }

  /** Validation errors of `changes`, checked in a session that holds nothing else. */
  private async _validateForSave(
    target: ParamsetTarget,
    changes: Map<string, unknown>,
  ): Promise<Record<string, string>> {
    this._sessionTask++;
    await this._sessionQueue;
    try {
      const errors = await this._replaySession(target, changes);
      this._sessionActive = true;
      return errors;
    } catch {
      // No session to be had: the write itself still validates every value.
      this._sessionActive = false;
      return {};
    }
  }

  private _findParameter(parameterId: string) {
    if (!this._schema) return undefined;
    for (const section of this._schema.sections) {
      const found = section.parameters.find((p) => p.id === parameterId);
      if (found) return found;
    }
    return undefined;
  }

  private async _promptDiscard(): Promise<boolean> {
    return showConfirmationDialog(this, {
      title: this._l("channel_config.unsaved_title"),
      text: this._l("channel_config.unsaved_warning"),
      confirmText: this._l("channel_config.discard"),
      dismissText: this._l("common.cancel"),
      destructive: true,
    });
  }

  private async _handleBack(): Promise<void> {
    if (this._isDirty && !(await this._promptDiscard())) {
      return;
    }
    // Clean up session
    if (this._sessionActive) {
      try {
        await sessionDiscard(this.hass, this.entryId, this.channelAddress, this.paramsetKey);
      } catch {
        /* best-effort */
      }
      this._sessionActive = false;
    }
    this.dispatchEvent(new CustomEvent("back", { bubbles: true, composed: true }));
  }

  private _handleExpertModeToggle(e: Event): void {
    this._expertMode = (e.target as HTMLInputElement).checked;
  }

  private _handleIconError(e: Event): void {
    (e.target as HTMLImageElement).style.display = "none";
  }

  render() {
    if (this._loading) {
      return html`<div class="loading">${this._l("common.loading")}</div>`;
    }
    if (this._error && !this._schema) {
      return html`<div class="error">
        ${this._error}
        <br />
        <ha-button outlined @click=${this._fetchSchema}> ${this._l("common.retry")} </ha-button>
      </div>`;
    }

    return html`
      <ha-icon-button
        class="back-button"
        .path=${"M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z"}
        @click=${this._handleBack}
        .label=${this._l("common.back")}
      ></ha-icon-button>

      <div class="config-header">
        ${
          this._schema?.device_icon
            ? html`<img
                class="device-icon"
                src=${getDeviceIconUrl(this.entryId, this._schema.device_icon)}
                alt=""
                @error=${this._handleIconError}
              />`
            : nothing
        }
        <div class="config-header-text">
          ${this.deviceName ? html`<h2>${this.deviceName}</h2>` : nothing}
          <div class="device-info">
            ${this.channelAddress} —
            ${this._schema?.channel_type_label || this._schema?.channel_type || ""} —
            ${this.paramsetKey}
          </div>
        </div>
      </div>

      <div class="expert-toggle">
        <label class="expert-label">
          <ha-switch
            .checked=${this._expertMode}
            @change=${this._handleExpertModeToggle}
          ></ha-switch>
          <span>${this._l("channel_config.expert_mode")}</span>
        </label>
        <span class="expert-hint">${this._l("channel_config.expert_mode_hint")}</span>
      </div>

      <div aria-live="polite">
        ${this._error ? html`<div class="error">${this._error}</div>` : nothing}
      </div>
      ${
        this._schema
          ? html`
              <hm-config-form
                .hass=${this.hass}
                .schema=${this._schema}
                .pendingChanges=${this._pendingChanges}
                .validationErrors=${this._validationErrors}
                .expertMode=${this._expertMode}
                .entryId=${this.entryId}
                .interfaceId=${this.interfaceId}
                .channelAddress=${this.channelAddress}
                @value-changed=${this._handleValueChanged}
              ></hm-config-form>
            `
          : nothing
      }
      ${
        this.editable
          ? html`
              <div class="action-bar-split action-bar-sticky">
                <div class="action-bar-left">
                  <ha-icon-button
                    data-action="undo"
                    @click=${this._handleUndo}
                    .disabled=${!this._canUndo || this._saving}
                    .label=${this._l("channel_config.undo")}
                    .path=${"M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z"}
                  ></ha-icon-button>
                  <ha-icon-button
                    data-action="redo"
                    @click=${this._handleRedo}
                    .disabled=${!this._canRedo || this._saving}
                    .label=${this._l("channel_config.redo")}
                    .path=${"M18.4,10.6C16.55,9 14.15,8 11.5,8C6.85,8 2.92,11.03 1.54,15.22L3.9,16C4.95,12.81 7.95,10.5 11.5,10.5C13.45,10.5 15.23,11.22 16.62,12.38L13,16H22V7L18.4,10.6Z"}
                  ></ha-icon-button>
                </div>
                <div class="action-bar-right">
                  <ha-button
                    outlined
                    data-action="reset-defaults"
                    @click=${this._handleResetDefaults}
                    .disabled=${this._saving}
                  >
                    ${this._l("channel_config.reset_defaults")}
                  </ha-button>
                  <ha-button
                    outlined
                    @click=${this._handleDiscard}
                    .disabled=${!this._isDirty || this._saving}
                  >
                    ${this._l("channel_config.discard")}
                  </ha-button>
                  <ha-button
                    raised
                    data-action="save"
                    @click=${this._handleSave}
                    .disabled=${!this._isDirty || this._saving}
                  >
                    ${
                      this._saving
                        ? this._l("channel_config.saving")
                        : this._l("channel_config.save")
                    }
                  </ha-button>
                </div>
              </div>
            `
          : nothing
      }
    `;
  }

  static styles = [
    sharedStyles,
    css`
      .config-header {
        display: flex;
        align-items: center;
        gap: 16px;
        margin-bottom: 16px;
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

      .config-header-text h2 {
        margin: 8px 0 4px;
        font-size: 20px;
        font-weight: 400;
      }

      ha-icon-button[disabled] {
        opacity: 0.5;
      }

      .expert-toggle {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 16px;
      }

      .expert-label {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--primary-text-color);
        cursor: pointer;
      }

      .expert-hint {
        font-size: 12px;
        color: var(--secondary-text-color);
      }

      .action-bar-split {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px;
        border-top: 1px solid var(--divider-color);
      }

      .action-bar-left,
      .action-bar-right {
        display: flex;
        gap: 8px;
      }

      @media (max-width: 600px) {
        .action-bar-split {
          flex-direction: column;
          gap: 12px;
        }

        .action-bar-left,
        .action-bar-right {
          width: 100%;
          justify-content: stretch;
        }

        .action-bar-right {
          flex-direction: column;
        }

        .action-bar-right ha-button {
          width: 100%;
        }
      }
    `,
  ];
}
