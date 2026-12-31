import { LitElement, html, css, PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import {
  HomematicScheduleCardConfig,
  HomeAssistant,
  ScheduleEntityAttributes,
  WEEKDAYS,
  Weekday,
  SimpleProfileData,
  EntityConfigOrString,
  TimeBlock,
} from "./types";
import "./editor";
import "@hmip/schedule-ui";
import {
  parseSimpleWeekdaySchedule,
  timeBlocksToSimpleWeekdayData,
  calculateBaseTemperature,
  validateSimpleWeekdayData,
  validateSimpleProfileData,
  getActiveProfileFromIndex,
  getDeviceAddress,
  readImportFile,
  ImportFileTooLargeError,
} from "@hmip/schedule-core";
import type { ClimateValidationMessage as ValidationMessage } from "@hmip/schedule-core";
import type {
  GridTranslations,
  EditorTranslations,
  WeekdayClickDetail,
  CopyScheduleDetail,
  PasteScheduleDetail,
  SaveScheduleDetail,
  ValidationFailedDetail,
} from "@hmip/schedule-ui";
import { getTranslations, formatString, Translations } from "./localization";
import {
  errorMessage,
  isUnauthorized,
  setClimateActiveProfile,
  setClimateScheduleWeekday,
  reloadDeviceConfig,
} from "@hmip/panel-api";

/** The thermostat and profile a write goes to, fixed when the action starts. */
interface WriteTarget {
  entityId: string;
  profile: string;
}

export class HomematicScheduleCard extends LitElement {
  // Visual editor support
  static getConfigElement() {
    return document.createElement("homematicip-local-climate-schedule-card-editor");
  }

  static getStubConfig(hass: HomeAssistant) {
    const climateEntities = Object.keys(hass.states).filter(
      (eid) =>
        eid.startsWith("climate.") && hass.states[eid].attributes?.schedule_data !== undefined,
    );
    return {
      type: "custom:homematicip-local-climate-schedule-card",
      entities: climateEntities.length > 0 ? [climateEntities[0]] : [],
    };
  }

  @property({ attribute: false }) public hass!: HomeAssistant;
  @state() private _config?: HomematicScheduleCardConfig;
  /** The profile `_scheduleData` belongs to, as the entity names it. */
  @state() private _currentProfile?: string;
  @state() private _activeDeviceProfile?: string;
  private _lastScheduleDataHash?: string;
  @state() private _scheduleData?: SimpleProfileData;
  @state() private _availableProfiles: string[] = [];
  /** The configured profile already asked for, as `entity|profile`. */
  private _requestedProfile?: string;
  @state() private _activeEntityId?: string;
  @state() private _editingWeekday?: Weekday;
  /** What the open editor edits; the card may move on to another profile meanwhile. */
  private _editSession?: WriteTarget & { scheduleData: SimpleProfileData };
  @state() private _copiedSchedule?: {
    weekday: Weekday;
    blocks: TimeBlock[];
    baseTemperature?: number;
  };
  @state() private _isLoading: boolean = false;
  private _loadingTimeoutId?: number;
  @state() private _translations: Translations = getTranslations("en");
  private _weekdayShortLabelMap?: Record<Weekday, string>;
  private _weekdayLongLabelMap?: Record<Weekday, string>;
  @state() private _minTemp: number = 5.0;
  @state() private _maxTemp: number = 30.5;
  @state() private _tempStep: number = 0.5;
  @state() private _alertMessage?: string;
  @state() private _alertType: "error" | "warning" | "info" | "success" = "error";

  private _showAlert(
    message: string,
    type: "error" | "warning" | "info" | "success" = "error",
  ): void {
    this._alertMessage = message;
    this._alertType = type;
  }

  private _dismissAlert(): void {
    this._alertMessage = undefined;
  }

  private get _isEditable(): boolean {
    return this._config?.editable ?? true;
  }

  /** Where a write that starts now goes, or undefined when the entity names no profile. */
  private _writeTarget(): WriteTarget | undefined {
    const entityId = this._getActiveEntityId();
    if (!entityId || !this._currentProfile) return undefined;
    return { entityId, profile: this._currentProfile };
  }

  public setConfig(config: HomematicScheduleCardConfig): void {
    const entityIds: string[] = [];
    const addEntity = (entityId?: string) => {
      if (!entityId) return;
      const trimmed = entityId.trim();
      if (!trimmed) return;
      if (!entityIds.includes(trimmed)) {
        entityIds.push(trimmed);
      }
    };

    addEntity(config.entity);
    if (Array.isArray(config.entities)) {
      config.entities.forEach((entityConfig) => {
        const entityId = typeof entityConfig === "string" ? entityConfig : entityConfig.entity;
        addEntity(entityId);
      });
    }

    if (entityIds.length === 0) {
      this._config = {
        show_profile_selector: true,
        editable: true,
        show_temperature: true,
        show_gradient: false,
        hour_format: "24",
        ...config,
        entities: [],
      };
      this._activeEntityId = undefined;
      this._scheduleData = undefined;
      return;
    }

    entityIds.sort((a, b) => a.localeCompare(b));

    const previousEntity = this._activeEntityId;
    const fallbackEntity = entityIds[0];
    const nextActiveEntity =
      previousEntity && entityIds.includes(previousEntity) ? previousEntity : fallbackEntity;

    this._config = {
      show_profile_selector: true,
      editable: true,
      show_temperature: true,
      temperature_unit: "\u00B0C",
      hour_format: "24",
      ...config,
      entity: fallbackEntity,
    };

    this._activeEntityId = nextActiveEntity;
    this._copiedSchedule = undefined;
    this._editingWeekday = undefined;

    this._updateLanguage();
  }

  private _getPreferredLanguage(hassInstance?: HomeAssistant): string | undefined {
    return hassInstance?.language || hassInstance?.locale?.language;
  }

  private _updateLanguage(): void {
    let language = "en";

    if (this._config?.language) {
      language = this._config.language;
    } else {
      const hassLanguage = this._getPreferredLanguage(this.hass);
      if (hassLanguage) {
        language = hassLanguage;
      }
    }

    this._translations = getTranslations(language);
    this._weekdayShortLabelMap = this._createWeekdayLabelMap("short");
    this._weekdayLongLabelMap = this._createWeekdayLabelMap("long");
  }

  private _createWeekdayLabelMap(format: "short" | "long"): Record<Weekday, string> {
    const labels =
      format === "short" ? this._translations.weekdays.short : this._translations.weekdays.long;
    return {
      MONDAY: labels.monday,
      TUESDAY: labels.tuesday,
      WEDNESDAY: labels.wednesday,
      THURSDAY: labels.thursday,
      FRIDAY: labels.friday,
      SATURDAY: labels.saturday,
      SUNDAY: labels.sunday,
    };
  }

  private _getWeekdayLabel(weekday: Weekday, format: "short" | "long" = "short"): string {
    if (format === "long") {
      if (!this._weekdayLongLabelMap) {
        this._weekdayLongLabelMap = this._createWeekdayLabelMap("long");
      }
      return this._weekdayLongLabelMap[weekday];
    }

    if (!this._weekdayShortLabelMap) {
      this._weekdayShortLabelMap = this._createWeekdayLabelMap("short");
    }
    return this._weekdayShortLabelMap[weekday];
  }

  private _getEntityId(entityConfig: EntityConfigOrString): string {
    return typeof entityConfig === "string" ? entityConfig : entityConfig.entity;
  }

  private _getEntityOptions(): string[] {
    if (!this._config) {
      return [];
    }
    if (this._config.entities?.length) {
      return this._config.entities
        .map((e) => this._getEntityId(e))
        .sort((a, b) => a.localeCompare(b));
    }
    return this._config.entity ? [this._config.entity] : [];
  }

  private _getEntityDisplayName(entityId: string): string {
    if (this._config?.entities?.length) {
      const entityConfig = this._config.entities.find((e) => this._getEntityId(e) === entityId);
      if (entityConfig && typeof entityConfig !== "string" && entityConfig.name) {
        return entityConfig.name;
      }
    }
    return (this.hass?.states?.[entityId]?.attributes.friendly_name as string) || entityId;
  }

  private _getProfileDisplayName(profileId: string): string {
    const activeEntityId = this._getActiveEntityId();
    if (activeEntityId && this._config?.entities?.length) {
      const entityConfig = this._config.entities.find(
        (e) => this._getEntityId(e) === activeEntityId,
      );
      if (
        entityConfig &&
        typeof entityConfig !== "string" &&
        entityConfig.profile_names?.[profileId]
      ) {
        return `${profileId} - ${entityConfig.profile_names[profileId]}`;
      }
    }
    return profileId;
  }

  private _getActiveEntityId(): string | undefined {
    const entities = this._getEntityOptions();
    if (entities.length === 0) {
      return undefined;
    }
    if (this._activeEntityId && entities.includes(this._activeEntityId)) {
      return this._activeEntityId;
    }
    return entities[0];
  }

  private _needsManualReload(entityId?: string): boolean {
    if (!entityId || !this.hass) return false;
    const entity = this.hass.states[entityId];
    if (!entity?.attributes?.interface_id) return false;
    const interfaceId = entity.attributes.interface_id as string;
    return (
      interfaceId.endsWith("BidCos-RF") ||
      interfaceId.endsWith("BidCos-Wired") ||
      interfaceId.endsWith("VirtualDevices")
    );
  }

  private _getDeviceAddress(entityId: string): string | undefined {
    const entity = this.hass?.states[entityId];
    return getDeviceAddress(entity?.attributes?.address as string | undefined);
  }

  private _requireDeviceAddress(entityId: string): string {
    const deviceAddress = this._getDeviceAddress(entityId);
    if (!deviceAddress) {
      throw new Error(
        `Cannot resolve device_address for entity ${entityId}. ` +
          `Ensure the entity has a valid address attribute (format: "device_address:channel").`,
      );
    }
    return deviceAddress;
  }

  private _requireConfigEntryId(entityId: string): string {
    const entity = this.hass?.states[entityId];
    const configEntryId = entity?.attributes?.config_entry_id as string | undefined;
    if (!configEntryId) {
      throw new Error(
        `Cannot resolve config_entry_id for entity ${entityId}. ` +
          `Ensure the entity has a valid config_entry_id attribute.`,
      );
    }
    return configEntryId;
  }

  private async _callSetActiveProfile(entityId: string, profile: string): Promise<void> {
    const configEntryId = this._requireConfigEntryId(entityId);
    const deviceAddress = this._requireDeviceAddress(entityId);
    await setClimateActiveProfile(this.hass, configEntryId, deviceAddress, profile);
  }

  private async _callSetScheduleWeekday(
    entityId: string,
    profile: string,
    weekday: string,
    baseTemperature: number,
    periods: { starttime: string; endtime: string; temperature: number }[],
  ): Promise<void> {
    const configEntryId = this._requireConfigEntryId(entityId);
    const deviceAddress = this._requireDeviceAddress(entityId);
    await setClimateScheduleWeekday(
      this.hass,
      configEntryId,
      deviceAddress,
      profile,
      weekday,
      baseTemperature,
      periods,
    );
  }

  private _scheduleReloadDeviceConfig(entityId: string): void {
    if (!this.hass) return;
    const deviceAddress = this._getDeviceAddress(entityId);
    if (!deviceAddress) return;
    const entity = this.hass.states[entityId];
    const configEntryId = entity?.attributes?.config_entry_id as string | undefined;
    if (!configEntryId) return;

    setTimeout(async () => {
      try {
        await reloadDeviceConfig(this.hass, configEntryId, deviceAddress);
      } catch {
        // Silently fail — reload is best-effort for BidCos devices
      }
    }, 5000);
  }

  private _formatValidationParams(params?: Record<string, string>): Record<string, string> {
    if (!params) {
      return {};
    }
    const formatted: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) {
      if (key === "weekday" && (WEEKDAYS as readonly Weekday[]).includes(value as Weekday)) {
        formatted.weekday = this._getWeekdayLabel(value as Weekday, "long");
      } else {
        formatted[key] = value;
      }
    }
    return formatted;
  }

  private _translateValidationMessage(message: ValidationMessage): string {
    const template = this._translations.validationMessages[message.key] || message.key;
    const params = this._formatValidationParams(message.params);

    if (message.nested) {
      params.details = this._translateValidationMessage(message.nested);
    }

    return formatString(template, params);
  }

  public getCardSize(): number {
    return 12;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (!this._editingWeekday) this._editSession = undefined;

    if (changedProps.has("hass") && this._config) {
      this._updateFromEntity();

      const oldHass = changedProps.get("hass") as HomeAssistant | undefined;
      const newLanguage = this._getPreferredLanguage(this.hass);
      const oldLanguage = this._getPreferredLanguage(oldHass);

      if (newLanguage !== oldLanguage) {
        this._updateLanguage();
      }
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._loadingTimeoutId !== undefined) {
      clearTimeout(this._loadingTimeoutId);
      this._loadingTimeoutId = undefined;
    }
  }

  private _updateFromEntity(): void {
    if (!this.hass || !this._config) return;

    const entityId = this._getActiveEntityId();
    if (!entityId) {
      this._currentProfile = undefined;
      this._activeDeviceProfile = undefined;
      this._scheduleData = undefined;
      this._availableProfiles = [];
      return;
    }

    const entityState = this.hass.states?.[entityId];
    if (!entityState) {
      this._currentProfile = undefined;
      this._activeDeviceProfile = undefined;
      this._scheduleData = undefined;
      this._availableProfiles = [];
      return;
    }

    const attrs = entityState.attributes as unknown as ScheduleEntityAttributes;

    if (entityId.startsWith("sensor.") && attrs.schedule_type !== "climate") {
      this._currentProfile = undefined;
      this._activeDeviceProfile = undefined;
      this._scheduleData = undefined;
      this._availableProfiles = [];
      return;
    }

    if (!attrs.schedule_data) {
      this._currentProfile = undefined;
      this._activeDeviceProfile = undefined;
      this._scheduleData = undefined;
      this._availableProfiles = [];
      return;
    }

    const deviceProfile = getActiveProfileFromIndex(attrs.device_active_profile_index);
    const deviceProfileChanged =
      deviceProfile !== undefined &&
      this._activeDeviceProfile !== undefined &&
      deviceProfile !== this._activeDeviceProfile;
    this._activeDeviceProfile = deviceProfile;

    // `schedule_data` holds the one profile the integration currently shows to
    // every card. The entity names it, so label and write exactly that one; the
    // configured or the device's profile can be another.
    this._currentProfile = attrs.current_schedule_profile || attrs.active_profile;

    if (deviceProfileChanged) {
      this._requestProfile(entityId, this._config.profile || deviceProfile);
    } else if (this._config.profile) {
      // Once per entity: a user or another card may choose a different one later.
      const request = `${entityId}|${this._config.profile}`;
      if (this._requestedProfile !== request) {
        this._requestedProfile = request;
        if (this._config.profile !== this._currentProfile) {
          this._requestProfile(entityId, this._config.profile);
        }
      }
    }

    this._scheduleData = attrs.schedule_data;
    this._availableProfiles = (attrs.available_profiles || [])
      .slice()
      .sort((a, b) => a.localeCompare(b));

    this._minTemp = attrs.min_temp ?? 5.0;
    this._maxTemp = attrs.max_temp ?? 30.5;
    this._tempStep = attrs.target_temp_step ?? 0.5;

    this._lastScheduleDataHash = attrs.schedule_data
      ? JSON.stringify(attrs.schedule_data)
      : undefined;
  }

  /** Ask the integration to show `profile`; its data arrives with a state update. */
  private _requestProfile(entityId: string, profile: string): void {
    if (!this.hass) return;
    this._callSetActiveProfile(entityId, profile).catch(() => {
      // Silently ignore errors
    });
  }

  private async _handleProfileChange(e: CustomEvent): Promise<void> {
    e.stopPropagation();
    const newProfile = e.detail.value;

    const entityId = this._getActiveEntityId();
    if (!this._config || !this.hass || !entityId) return;

    if (this._editingWeekday) {
      const confirmed = confirm(this._translations.ui.confirmDiscardChanges);
      if (!confirmed) {
        // Puts the selector back to the profile that is shown.
        this.requestUpdate();
        return;
      }
      this._editingWeekday = undefined;
    }

    try {
      await this._callSetActiveProfile(entityId, newProfile);
    } catch (err) {
      console.error("Failed to load profile data:", err);
      if (isUnauthorized(err)) {
        this._showAlert(this._translations.errors.insufficientPermissions);
      } else {
        this._showAlert(
          formatString(this._translations.errors.failedToChangeProfile, {
            error: errorMessage(err),
          }),
        );
      }
    }
  }

  // Grid event handlers
  private _onWeekdayClick(e: CustomEvent<WeekdayClickDetail>): void {
    if (!this._isEditable) return;
    const target = this._writeTarget();
    if (!this._scheduleData || !target) return;
    if (!this._editingWeekday) {
      this._editSession = { ...target, scheduleData: this._scheduleData };
    }
    this._editingWeekday = e.detail.weekday;
  }

  private _onCopySchedule(e: CustomEvent<CopyScheduleDetail>): void {
    const weekday = e.detail.weekday;
    if (!this._scheduleData) return;

    const blocks = this._getParsedBlocks(weekday);

    let baseTemperature: number | undefined;
    const weekdayData = this._scheduleData[weekday];
    if (weekdayData) {
      baseTemperature = parseSimpleWeekdaySchedule(weekdayData).baseTemperature;
    } else {
      baseTemperature = calculateBaseTemperature(blocks);
    }

    this._copiedSchedule = {
      weekday,
      blocks: JSON.parse(JSON.stringify(blocks)),
      baseTemperature,
    };

    console.info(`Copied schedule from ${weekday}`);
  }

  private async _onPasteSchedule(e: CustomEvent<PasteScheduleDetail>): Promise<void> {
    if (!this._isEditable) return;
    const weekday = e.detail.weekday;
    const target = this._writeTarget();
    if (!this._config || !this.hass || !target || !this._copiedSchedule) {
      return;
    }
    const { entityId, profile } = target;

    const baseTemperature =
      this._copiedSchedule.baseTemperature ?? calculateBaseTemperature(this._copiedSchedule.blocks);

    const simpleWeekdayData = timeBlocksToSimpleWeekdayData(
      this._copiedSchedule.blocks,
      baseTemperature,
    );

    const validationError = validateSimpleWeekdayData(
      simpleWeekdayData,
      this._minTemp,
      this._maxTemp,
    );
    if (validationError) {
      const localizedError = this._translateValidationMessage(validationError);
      this._showAlert(
        formatString(this._translations.errors.invalidSchedule, { error: localizedError }),
      );
      return;
    }

    this._isLoading = true;
    this._loadingTimeoutId = window.setTimeout(() => {
      this._isLoading = false;
      this._loadingTimeoutId = undefined;
    }, 10000);

    try {
      const { base_temperature: baseTemp, periods } = simpleWeekdayData;
      await this._callSetScheduleWeekday(entityId, profile, weekday, baseTemp, periods);

      this._updateFromEntity();
      this.requestUpdate();

      console.info(`Pasted schedule to ${weekday}`);

      if (this._needsManualReload(entityId)) {
        this._scheduleReloadDeviceConfig(entityId);
      }
    } catch (err) {
      console.error("Failed to paste schedule:", err);
      if (isUnauthorized(err)) {
        this._showAlert(this._translations.errors.insufficientPermissions);
      } else {
        this._showAlert(
          formatString(this._translations.errors.failedToPasteSchedule, {
            error: errorMessage(err),
          }),
        );
      }
    } finally {
      if (this._loadingTimeoutId !== undefined) {
        clearTimeout(this._loadingTimeoutId);
        this._loadingTimeoutId = undefined;
      }
      this._isLoading = false;
    }
  }

  // Editor event handlers
  private async _onSaveSchedule(e: CustomEvent<SaveScheduleDetail>): Promise<void> {
    const target = this._editSession ?? this._writeTarget();
    if (!this._config || !this.hass || !target) return;
    const { entityId, profile } = target;

    // The editor reports every weekday it changed; the service writes one at a
    // time, so they go out in order and the first failure aborts the rest.
    const days = e.detail.days.map((day) => ({
      weekday: day.weekday,
      data: timeBlocksToSimpleWeekdayData(day.blocks, day.baseTemperature),
    }));

    for (const { data } of days) {
      const validationError = validateSimpleWeekdayData(data, this._minTemp, this._maxTemp);
      if (validationError) {
        const localizedError = this._translateValidationMessage(validationError);
        this._showAlert(
          formatString(this._translations.errors.invalidSchedule, { error: localizedError }),
        );
        return;
      }
    }

    this._isLoading = true;
    this._loadingTimeoutId = window.setTimeout(() => {
      this._isLoading = false;
      this._loadingTimeoutId = undefined;
    }, 10000);

    try {
      for (const { weekday, data } of days) {
        const { base_temperature: baseTemp, periods } = data;
        await this._callSetScheduleWeekday(entityId, profile, weekday, baseTemp, periods);
      }

      this._updateFromEntity();
      this.requestUpdate();

      this._editingWeekday = undefined;

      if (this._needsManualReload(entityId)) {
        this._scheduleReloadDeviceConfig(entityId);
      }
    } catch (err) {
      console.error("Failed to save schedule:", err);
      if (isUnauthorized(err)) {
        this._showAlert(this._translations.errors.insufficientPermissions);
      } else {
        this._showAlert(
          formatString(this._translations.errors.failedToSaveSchedule, {
            error: errorMessage(err),
          }),
        );
      }
    } finally {
      if (this._loadingTimeoutId !== undefined) {
        clearTimeout(this._loadingTimeoutId);
        this._loadingTimeoutId = undefined;
      }
      this._isLoading = false;
    }
  }

  private _onValidationFailed(e: CustomEvent<ValidationFailedDetail>): void {
    this._showAlert(
      formatString(this._translations.errors.invalidSchedule, { error: e.detail.error }),
    );
  }

  private _onEditorClosed(): void {
    this._editingWeekday = undefined;
  }

  private _getParsedBlocks(weekday: Weekday): TimeBlock[] {
    if (this._scheduleData) {
      const weekdayData = this._scheduleData[weekday];
      if (!weekdayData) return [];
      const { blocks } = parseSimpleWeekdaySchedule(weekdayData);
      return blocks;
    }
    return [];
  }

  private _exportSchedule(): void {
    if (!this._currentProfile) return;
    if (!this._scheduleData) return;

    try {
      const exportData = {
        version: "2.0",
        profile: this._currentProfile,
        exported: new Date().toISOString(),
        scheduleData: this._scheduleData,
        format: "simple",
      };

      const jsonString = JSON.stringify(exportData, null, 2);

      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `schedule-${this._currentProfile}-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      console.info("Schedule exported successfully");
    } catch (err) {
      console.error("Failed to export schedule:", err);
      this._showAlert(
        formatString(this._translations.errors.failedToExport, { error: errorMessage(err) }),
      );
    }
  }

  private _importSchedule(): void {
    const target = this._writeTarget();
    if (!this._isEditable || !target) return;
    const { entityId, profile } = target;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";

    input.onchange = async (e: Event) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      if (!file.name.endsWith(".json") && file.type !== "application/json") {
        this._showAlert(this._translations.errors.invalidImportFile);
        return;
      }

      try {
        const text = await readImportFile(file);
        let importData: unknown;

        try {
          importData = JSON.parse(text);
        } catch {
          this._showAlert(this._translations.errors.invalidImportFormat);
          return;
        }

        if (!importData || typeof importData !== "object") {
          this._showAlert(this._translations.errors.invalidImportFormat);
          return;
        }

        const data = importData as Record<string, unknown>;

        let scheduleData: unknown;
        if ("scheduleData" in data) {
          scheduleData = data.scheduleData;
        } else {
          scheduleData = importData;
        }

        const validationError = validateSimpleProfileData(scheduleData);

        if (validationError) {
          const localizedError = this._translateValidationMessage(validationError);
          this._showAlert(
            formatString(this._translations.errors.invalidImportData, { error: localizedError }),
          );
          return;
        }

        if (!this._config || !this.hass) return;

        const question = formatString(this._translations.ui.confirmImport, {
          name: this._getEntityDisplayName(entityId),
          profile,
        });
        if (!confirm(question)) return;

        this._isLoading = true;
        this._loadingTimeoutId = window.setTimeout(() => {
          this._isLoading = false;
          this._loadingTimeoutId = undefined;
        }, 10000);

        try {
          const importedSchedule = scheduleData as SimpleProfileData;
          for (const weekday of WEEKDAYS) {
            const simpleWeekdayData = importedSchedule[weekday];
            if (simpleWeekdayData) {
              const { base_temperature: baseTemperature, periods } = simpleWeekdayData;
              await this._callSetScheduleWeekday(
                entityId,
                profile,
                weekday,
                baseTemperature,
                periods,
              );
            }
          }

          this._updateFromEntity();
          this.requestUpdate();

          console.info("Schedule imported successfully");
          this._showAlert(this._translations.ui.importSuccess, "success");

          if (this._needsManualReload(entityId)) {
            this._scheduleReloadDeviceConfig(entityId);
          }
        } catch (err) {
          console.error("Failed to import schedule:", err);
          this._showAlert(
            isUnauthorized(err)
              ? this._translations.errors.insufficientPermissions
              : formatString(this._translations.errors.failedToImport, {
                  error: errorMessage(err),
                }),
          );
        } finally {
          if (this._loadingTimeoutId !== undefined) {
            clearTimeout(this._loadingTimeoutId);
            this._loadingTimeoutId = undefined;
          }
          this._isLoading = false;
        }
      } catch (err) {
        console.error("Failed to read import file:", err);
        this._showAlert(
          err instanceof ImportFileTooLargeError
            ? this._translations.errors.importFileTooLarge
            : formatString(this._translations.errors.failedToImport, { error: errorMessage(err) }),
        );
      }
    };

    input.click();
  }

  private _buildGridTranslations(): GridTranslations {
    if (!this._weekdayShortLabelMap) {
      this._weekdayShortLabelMap = this._createWeekdayLabelMap("short");
    }
    if (!this._weekdayLongLabelMap) {
      this._weekdayLongLabelMap = this._createWeekdayLabelMap("long");
    }
    return {
      weekdayShortLabels: this._weekdayShortLabelMap,
      weekdayLongLabels: this._weekdayLongLabelMap,
      clickToEdit: this._translations.ui.clickToEdit,
      copySchedule: this._translations.ui.copySchedule,
      pasteSchedule: this._translations.ui.pasteSchedule,
    };
  }

  private _buildEditorTranslations(): EditorTranslations {
    if (!this._weekdayShortLabelMap) {
      this._weekdayShortLabelMap = this._createWeekdayLabelMap("short");
    }
    if (!this._weekdayLongLabelMap) {
      this._weekdayLongLabelMap = this._createWeekdayLabelMap("long");
    }
    return {
      weekdayShortLabels: this._weekdayShortLabelMap,
      weekdayLongLabels: this._weekdayLongLabelMap,
      edit: this._translations.ui.edit,
      cancel: this._translations.ui.cancel,
      save: this._translations.ui.save,
      saveAll: this._translations.ui.saveAll,
      discard: this._translations.ui.discard,
      keepEditing: this._translations.ui.keepEditing,
      unsavedChanges: this._translations.ui.unsavedChanges,
      confirmDiscardChanges: this._translations.ui.confirmDiscardChanges,
      addTimeBlock: this._translations.ui.addTimeBlock,
      from: this._translations.ui.from,
      to: this._translations.ui.to,
      baseTemperature: this._translations.ui.baseTemperature,
      baseTemperatureDescription: this._translations.ui.baseTemperatureDescription,
      temperaturePeriods: this._translations.ui.temperaturePeriods,
      editSlot: this._translations.ui.editSlot,
      saveSlot: this._translations.ui.saveSlot,
      cancelSlotEdit: this._translations.ui.cancelSlotEdit,
      removeSlot: this._translations.ui.removeSlot,
      close: this._translations.ui.close,
      undoShortcut: this._translations.ui.undoShortcut,
      redoShortcut: this._translations.ui.redoShortcut,
      warningsTitle: this._translations.warnings.title,
      validationMessages: this._translations.validationMessages,
    };
  }

  private _renderEntitySelector(entityIds: string[], activeEntityId?: string) {
    const selected =
      activeEntityId && entityIds.includes(activeEntityId) ? activeEntityId : entityIds[0];
    return html`
      <ha-select
        class="entity-selector"
        .value=${selected}
        .options=${[...entityIds]
          .sort((a, b) => a.localeCompare(b))
          .map((entityId) => ({
            value: entityId,
            label: this._getEntityDisplayName(entityId),
          }))}
        @selected=${this._handleEntitySelection}
        @closed=${(e: Event) => e.stopPropagation()}
      ></ha-select>
    `;
  }

  private _handleEntitySelection(e: CustomEvent): void {
    e.stopPropagation();
    const entityId = e.detail.value;
    if (!entityId || entityId === this._getActiveEntityId()) {
      return;
    }

    this._activeEntityId = entityId;
    this._editingWeekday = undefined;
    this._copiedSchedule = undefined;
    this._updateFromEntity();
  }

  protected render() {
    if (!this._config || !this.hass) {
      return html``;
    }

    const entityOptions = this._getEntityOptions();
    const multipleEntities = entityOptions.length > 1;
    const activeEntityId = this._getActiveEntityId();
    const entityState = activeEntityId ? this.hass.states?.[activeEntityId] : undefined;

    const headerTitle =
      this._config.name ||
      (activeEntityId ? this._getEntityDisplayName(activeEntityId) : null) ||
      this._translations.ui.schedule;

    if (!entityState) {
      return html`
        <ha-card>
          <div class="card-header">
            <div class="name">${headerTitle}</div>
          </div>
          <div class="card-content">
            <div class="error">
              ${formatString(this._translations.ui.entityNotFound, {
                entity: activeEntityId || this._translations.ui.schedule,
              })}
            </div>
          </div>
        </ha-card>
      `;
    }

    if (activeEntityId?.startsWith("sensor.")) {
      const sensorAttrs = entityState.attributes as unknown as ScheduleEntityAttributes;
      if (sensorAttrs.schedule_type !== "climate") {
        return html`
          <ha-card>
            <div class="card-header">
              <div class="name">${headerTitle}</div>
            </div>
            <div class="card-content">
              <div class="error">
                ${formatString(this._translations.ui.sensorNotSupported, {
                  entity: activeEntityId,
                })}
              </div>
            </div>
          </ha-card>
        `;
      }
    }

    const currentAttrs = entityState.attributes as unknown as ScheduleEntityAttributes;
    if (!currentAttrs.schedule_data) {
      return html`
        <ha-card>
          <div class="card-header">
            <div class="name">${headerTitle}</div>
          </div>
          <div class="card-content">
            <div class="error">
              ${formatString(this._translations.ui.noScheduleData, {
                entity: activeEntityId || "",
              })}
            </div>
          </div>
        </ha-card>
      `;
    }

    return html`
      <ha-card>
        <div class="card-header">
          <div class="name">${headerTitle}</div>
        </div>
        <div class="header-controls">
          ${multipleEntities ? this._renderEntitySelector(entityOptions, activeEntityId) : ""}
          ${
            this._config.show_profile_selector && this._availableProfiles.length > 0
              ? html`
                  <ha-select
                    class="profile-selector"
                    .value=${live(this._currentProfile || "")}
                    .options=${this._availableProfiles.map((profile) => ({
                      value: profile,
                      label:
                        (profile === this._activeDeviceProfile ? "* " : "") +
                        this._getProfileDisplayName(profile),
                    }))}
                    @selected=${this._handleProfileChange}
                    @closed=${(e: Event) => e.stopPropagation()}
                  ></ha-select>
                `
              : ""
          }
          <ha-icon-button
            .path=${"M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z"}
            @click=${this._exportSchedule}
            .label=${this._translations.ui.exportTooltip}
            .disabled=${!this._scheduleData}
          ></ha-icon-button>
          ${
            this._isEditable
              ? html`<ha-icon-button
                  .path=${"M9,16V10H5L12,3L19,10H15V16H9M5,20V18H19V20H5Z"}
                  data-action="import"
                  @click=${this._importSchedule}
                  .label=${this._translations.ui.importTooltip}
                ></ha-icon-button>`
              : ""
          }
        </div>

        <div class="card-content">
          ${
            this._alertMessage
              ? html`<ha-alert
                  .alertType=${this._alertType}
                  dismissable
                  @alert-dismissed-clicked=${this._dismissAlert}
                  >${this._alertMessage}</ha-alert
                >`
              : ""
          }
          ${
            this._scheduleData
              ? html`
                  <hmip-schedule-grid
                    .scheduleData=${this._scheduleData}
                    .editable=${this._isEditable && this._currentProfile !== undefined}
                    .showTemperature=${this._config.show_temperature ?? true}
                    .showGradient=${this._config.show_gradient ?? false}
                    .temperatureUnit=${this._config.temperature_unit || "\u00B0C"}
                    .hourFormat=${this._config.hour_format || "24"}
                    .translations=${this._buildGridTranslations()}
                    .copiedWeekday=${this._copiedSchedule?.weekday}
                    .editorOpen=${!!this._editingWeekday}
                    .currentProfile=${this._currentProfile}
                    .scheduleDataHash=${this._lastScheduleDataHash}
                    @weekday-click=${this._onWeekdayClick}
                    @copy-schedule=${this._onCopySchedule}
                    @paste-schedule=${this._onPasteSchedule}
                  ></hmip-schedule-grid>
                `
              : html`<div class="loading">${this._translations.ui.loading}</div>`
          }
        </div>

        ${
          this._isLoading
            ? html`
                <div class="loading-overlay">
                  <ha-circular-progress indeterminate></ha-circular-progress>
                </div>
              `
            : ""
        }
      </ha-card>

      <hmip-schedule-editor
        .open=${!!this._editingWeekday}
        .weekday=${this._editingWeekday}
        .scheduleData=${this._editSession?.scheduleData}
        .minTemp=${this._minTemp}
        .maxTemp=${this._maxTemp}
        .tempStep=${this._tempStep}
        .temperatureUnit=${this._config.temperature_unit || "\u00B0C"}
        .hourFormat=${this._config.hour_format || "24"}
        .translations=${this._buildEditorTranslations()}
        @save-schedule=${this._onSaveSchedule}
        @validation-failed=${this._onValidationFailed}
        @editor-closed=${this._onEditorClosed}
      ></hmip-schedule-editor>
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
      }

      ha-card {
        padding: 16px;
        overflow: hidden;
      }

      .card-header {
        display: block;
        margin-bottom: 8px;
      }

      .name {
        font-size: 24px;
        font-weight: 400;
        color: var(--primary-text-color);
        margin-bottom: 8px;
      }

      .header-controls {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-bottom: 24px;
        flex-wrap: wrap;
        max-width: 100%;
      }

      .profile-selector {
        flex-shrink: 0;
        max-width: 200px;
      }

      .entity-selector {
        flex: 1 1 auto;
        min-width: 150px;
        max-width: 100%;
      }

      ha-icon-button[disabled] {
        opacity: 0.5;
      }

      .card-content {
        position: relative;
        overflow: hidden;
      }

      .loading,
      .error {
        padding: 20px;
        text-align: center;
        color: var(--secondary-text-color);
      }

      .error {
        color: var(--error-color);
      }

      /* Loading overlay */
      .loading-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-color: rgba(0, 0, 0, 0.5);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1000;
        border-radius: 4px;
      }

      ha-circular-progress {
        color: var(--primary-color);
      }

      /* Mobile Optimization */
      @media (max-width: 768px) {
        ha-card {
          padding: 12px;
        }

        .card-header {
          flex-direction: column;
          align-items: stretch;
          gap: 12px;
          margin-bottom: 12px;
        }

        .name {
          font-size: 20px;
          text-align: center;
        }

        .header-controls {
          justify-content: center;
          flex-wrap: wrap;
        }

        .profile-selector {
          max-width: 100%;
        }
      }

      /* Small mobile devices (portrait phones) */
      @media (max-width: 480px) {
        ha-card {
          padding: 8px;
        }

        .name {
          font-size: 18px;
        }
      }
    `;
  }
}

// Declare the custom element for Home Assistant
declare global {
  interface HTMLElementTagNameMap {
    "homematicip-local-climate-schedule-card": HomematicScheduleCard;
  }
  interface Window {
    customCards?: Array<{
      type: string;
      name: string;
      description: string;
    }>;
  }
}

// Register custom element with migration guard:
// If the standalone HACS card is already loaded, skip registration to avoid
// a DOMException. The standalone version will continue to work until removed.
const ELEMENT_NAME = "homematicip-local-climate-schedule-card";
if (customElements.get(ELEMENT_NAME)) {
  console.warn(
    `%c HOMEMATICIP LOCAL %c The standalone HACS card "${ELEMENT_NAME}" is already loaded. ` +
      "This card is now included with the integration and the HACS version can be removed. " +
      "Go to HACS → Frontend → remove the climate schedule card resource.",
    "color: white; background: #e67e22; font-weight: 700;",
    "color: #e67e22; background: white; font-weight: 700;",
  );
} else {
  customElements.define(ELEMENT_NAME, HomematicScheduleCard);
}

// Register card in HA card picker
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === ELEMENT_NAME)) {
  window.customCards.push({
    type: ELEMENT_NAME,
    name: "Homematic(IP) Local Climate Schedule Card",
    description: "Display and edit Homematic thermostat schedules",
  });
}
