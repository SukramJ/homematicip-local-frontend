/**
 * Minimal HomeAssistant interface for WebSocket API calls.
 */
export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

/**
 * The part of Home Assistant's WebSocket connection (home-assistant-js-websocket
 * `Connection`) a subscription needs.
 */
export interface HassConnection {
  /** Starts a backend subscription; resolves with its unsubscribe once the backend accepted it. */
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: Record<string, unknown>,
  ): Promise<() => Promise<void>>;
  addEventListener(eventType: "ready", callback: () => void): void;
  removeEventListener(eventType: "ready", callback: () => void): void;
}

export interface HomeAssistant {
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
  /** `fetch` with the session's token, on Home Assistant's own origin. */
  fetchWithAuth?(path: string, init?: RequestInit): Promise<Response>;
  connection?: HassConnection;
  states?: Record<string, HassEntity>;
  config: { language: string };
  themes?: { darkMode: boolean };
}

// --- Device & Configuration types ---

export interface MaintenanceData {
  unreach?: boolean;
  low_bat?: boolean;
  rssi_device?: number;
  rssi_peer?: number;
  dutycycle?: boolean;
  config_pending?: boolean;
}

export interface DeviceInfo {
  address: string;
  interface: string;
  interface_id: string;
  model: string;
  model_description: string;
  name: string;
  firmware: string;
  device_icon?: string;
  channels: ChannelInfo[];
  maintenance: MaintenanceData;
}

export interface ChannelInfo {
  address: string;
  channel_type: string;
  channel_type_label: string;
  channel_name?: string;
  paramset_keys: string[];
}

export interface FormSchema {
  channel_address: string;
  channel_type: string;
  channel_type_label: string;
  device_icon?: string;
  sections: FormSection[];
  total_parameters: number;
  writable_parameters: number;
  subset_groups?: SubsetGroup[];
}

export interface FormSection {
  id: string;
  title: string;
  parameters: FormParameter[];
}

export interface FormParameter {
  id: string;
  label: string;
  description?: string;
  type: string;
  widget: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  default?: unknown;
  current_value: unknown;
  writable: boolean;
  modified: boolean;
  options?: string[];
  option_labels?: Record<string, string>;
  keypress_group?: "short" | "long" | "common";
  category?: "time" | "level" | "jump_target" | "condition" | "action" | "other";
  display_as_percent?: boolean;
  has_last_value?: boolean;
  hidden_by_default?: boolean;
  time_pair_id?: string;
  time_selector_type?: "timeOnOff" | "delay" | "rampOnOff";
  time_presets?: Array<{ base: number; factor: number; label: string }>;
  visible_when?: {
    trigger_param: string;
    trigger_value: unknown;
    invert: boolean;
  };
  presets?: Array<{ value: number; label: string }>;
  allow_custom_value?: boolean;
  subset_group_id?: string;
  operations?: number;
}

export interface SubsetOption {
  id: number;
  label: string;
  values: Record<string, number | string>;
}

export interface SubsetGroup {
  id: string;
  label: string;
  member_params: string[];
  options: SubsetOption[];
  current_option_id?: number;
}

export interface PutResult {
  success: boolean;
  validated: boolean;
  validation_errors: Record<string, string>;
}

export interface SessionState {
  is_dirty: boolean;
  can_undo: boolean;
  can_redo: boolean;
  validation_errors: Record<string, string>;
}

export interface SessionUndoRedoResult {
  performed: boolean;
  is_dirty: boolean;
  can_undo: boolean;
  can_redo: boolean;
}

export interface SessionSaveResult {
  success: boolean;
  validated: boolean;
  validation_errors: Record<string, string>;
  changes_applied: number;
}

export interface ExportResult {
  json_data: string;
}

export interface ImportResult {
  success: boolean;
  validated: boolean;
  validation_errors: Record<string, string>;
  imported_model: string;
  imported_at: string;
}

export interface HistoryEntry {
  timestamp: string;
  entry_id: string;
  interface_id: string;
  channel_address: string;
  device_name: string;
  device_model: string;
  paramset_key: string;
  changes: Record<string, { old: unknown; new: unknown }>;
  source: "manual" | "import" | "copy";
}

export interface HistoryResult {
  entries: HistoryEntry[];
  total: number;
}

// --- Link types ---

export interface LinkInfo {
  sender_address: string;
  receiver_address: string;
  name: string;
  description: string;
  flags: number;
  sender_device_name: string;
  sender_device_model: string;
  sender_channel_type: string;
  sender_channel_type_label: string;
  sender_channel_name?: string;
  receiver_device_name: string;
  receiver_device_model: string;
  receiver_channel_type: string;
  receiver_channel_type_label: string;
  receiver_channel_name?: string;
  peer_address: string;
  peer_device_name: string;
  peer_device_model: string;
  direction: "outgoing" | "incoming";
}

export interface LinkableChannel {
  address: string;
  channel_type: string;
  channel_type_label: string;
  channel_name?: string;
  device_address: string;
  device_name: string;
  device_model: string;
}

export interface ResolvedProfile {
  id: number;
  name: string;
  description: string;
  editable_params: string[];
  fixed_params: Record<string, number>;
  default_values: Record<string, number>;
}

export interface LinkProfilesResponse {
  profiles: ResolvedProfile[] | null;
  active_profile_id: number;
}

// --- Schedule types ---

export interface ScheduleDeviceInfo {
  address: string;
  name: string;
  model: string;
  interface_id: string;
  channel_address: string;
  schedule_type: "climate" | "default";
  schedule_domain?: string;
}

export interface ClimateScheduleData {
  schedule_data: Record<string, unknown>;
  available_profiles: string[];
  active_profile: string;
  device_active_profile_index: number | null;
  min_temp: number;
  max_temp: number;
  step: number;
}

export interface DeviceScheduleData {
  schedule_data: Record<string, unknown>;
  max_entries: number;
  available_target_channels: Record<string, unknown>;
  schedule_domain: string | null;
  schedule_enabled: Record<string, boolean> | null;
  supported_schedule_fields: string[];
}

// --- Ignored VALUES parameter types ---

export interface IgnoredParameter {
  id: string;
  label: string;
  description?: string;
}

export interface IgnoredChannelValues {
  address: string;
  parameters: IgnoredParameter[];
}

// --- Device firmware files ---

/** A firmware file the CCU stores and offers its devices. */
export interface FirmwareFile {
  id: string;
  /** The device type the firmware is for. */
  name: string;
  version: string;
  /** Oldest CCU firmware the file works with. */
  min_system_version: string | null;
}

/** A stored or removed file. */
export interface FirmwareFileChange {
  file: FirmwareFile;
  /** Interfaces that did not read the files again; they do at their next start. */
  refresh_failed: string[];
}

/** Firmware eQ-3 publishes that is newer than what devices run. */
export interface FirmwareOffer {
  name: string;
  version: string;
  /** Oldest firmware among the devices it is for. */
  installed_version: string;
  device_count: number;
  /** Whether the CCU already stores this version. */
  stored: boolean;
}

// --- Permissions ---

export interface UserPermissions {
  is_admin: boolean;
  permissions: string[];
  backend: string | null;
  /** Whether the entry's CCU stores firmware files this panel can manage; absent before 2.14.1. */
  firmware_files?: boolean;
}

/**
 * `central.model` of the openccu-loom backend. The direct-CCU (aiohomematic)
 * backend reports `"CCU"`; loom mediates the same CCU through its daemon and
 * reports its own identity, because that value also drives entity dispatch.
 *
 * Lives here, next to [UserPermissions.backend], so the panel shell and the
 * views can both compare against it without importing each other.
 */
export const BACKEND_LOOM = "openccu-loom";

// --- Integration dashboard types ---

export interface SystemHealthData {
  central_state: string;
  overall_health_score: number;
  [key: string]: unknown;
}

export interface ThrottleStats {
  interval: number;
  is_enabled: boolean;
  queue_size: number;
  throttled_count: number;
  critical_count: number;
  burst_count: number;
  burst_threshold: number;
  burst_window: number;
}

export interface IncidentSummary {
  total_incidents: number;
  incidents_by_type: Record<string, number>;
  incidents_by_severity: Record<string, number>;
}

export interface IncidentsResult {
  incidents: Record<string, unknown>[];
  summary: IncidentSummary;
}

export interface DeviceStatistics {
  total_devices: number;
  unreachable_devices: number;
  firmware_updatable_devices: number;
  by_interface: Record<string, { total: number; unreachable: number; firmware_updatable: number }>;
}

// --- Feature overview (homematicip_local/integration/get_feature_overview) ---

/** A text in the catalog's languages, keyed by language code (`en`, `de`). */
export type LocalizedText = Record<string, string>;

/** How a feature's data reaches the central. */
export type FeatureDelivery = "push" | "poll" | "hybrid" | "on_demand";

/** Support of one feature in one catalog column (`<variant>/<path>`). */
export interface FeatureCatalogCell {
  status: "supported" | "conditional" | "unsupported";
  /** What a `conditional` cell needs. */
  requires?: FeatureUnlock[];
}

export interface FeatureCatalogFeature {
  key: string;
  group: string;
  origin: string;
  delivery: FeatureDelivery;
  name: LocalizedText;
  /** One cell per `<variant>/<path>`; a missing cell counts as unsupported. */
  support: Record<string, FeatureCatalogCell>;
}

export interface FeatureCatalogVariant {
  name: LocalizedText;
  note?: LocalizedText;
  /** The access paths the variant is reachable on, in catalog order. */
  paths: string[];
}

/** The openccu-data feature catalog, as the integration ships it. */
export interface FeatureCatalog {
  schema_version: number;
  paths: Record<string, { name: LocalizedText }>;
  /** Variant key to variant, in catalog order. */
  variants: Record<string, FeatureCatalogVariant>;
  features: FeatureCatalogFeature[];
}

/**
 * A hint what would make a feature available: a catalog requirement
 * (`addon`, `backend`, `capability`, `config`, `scope`, `system`), another
 * variant (`variant`) or the other access path (`path`).
 */
export interface FeatureUnlock {
  kind: string;
  value: string;
  note?: LocalizedText;
}

/** The runtime state of one catalog feature on the entry's backend. */
export interface FeatureState {
  key: string;
  available: boolean;
  /** Why it is not available; null when it is. */
  reason: string | null;
  delivery: FeatureDelivery;
  /** Present only when the interval is known. */
  poll_interval_s?: number;
  unlock: FeatureUnlock[];
}

/** What the entry's backend is and offers, with the catalog to compare. */
export interface FeatureOverview {
  backend: string | null;
  /** The catalog variant of the own system, or `unknown`. */
  variant: string;
  /** The catalog access path: `direct` (aiohomematic) or `loom`. */
  path: string;
  ccu_type: string;
  is_ha_app: boolean;
  version: string;
  interfaces: string[];
  polled_interfaces: string[];
  value_change_supported: boolean | null;
  features: FeatureState[];
  catalog: FeatureCatalog;
}

// --- CCU types ---

export interface InboxDevice {
  device_id: string;
  address: string;
  name: string;
  device_type: string;
  interface: string;
}

export interface ServiceMessage {
  msg_id: string;
  name: string;
  message_code: string;
  value: string;
  value_text: string;
  display_name: string;
  timestamp: string;
  msg_type: number;
  msg_type_name: string;
  address: string;
  device_name: string;
  last_timestamp: string;
  counter: number;
  rooms: string[];
  functions: string[];
  quittable: boolean;
}

export interface AlarmMessage {
  alarm_id: string;
  name: string;
  message_code: string;
  display_name: string;
  description: string;
  device_name: string;
  timestamp: string;
  last_timestamp: string;
  counter: number;
  last_trigger: string;
  rooms: string[];
}

export interface SystemInformation {
  name: string;
  model: string | null;
  version: string | null;
  url: string;
  serial: string | null;
  hostname: string;
  ccu_type: string | null;
  auth_enabled: boolean | null;
  https_redirect_enabled: boolean | null;
  available_interfaces: string[];
  has_backup: boolean;
  has_system_update: boolean;
}

export interface BackupResult {
  success: boolean;
  filename: string;
  path: string;
  size: number;
}

export interface InstallModeInfo {
  remaining_seconds: number | null;
  active: boolean;
  available: boolean;
}

export interface InstallModeStatus {
  hmip: InstallModeInfo;
  bidcos: InstallModeInfo;
}

export interface SignalQualityDevice {
  address: string;
  name: string;
  model: string;
  interface_id: string;
  is_reachable: boolean;
  rssi_device: number | null;
  rssi_peer: number | null;
  signal_strength: number | null;
  low_battery: boolean | null;
}

export interface FirmwareDevice {
  address: string;
  name: string;
  model: string;
  interface_id: string;
  firmware: string;
  available_firmware: string | null;
  firmware_updatable: boolean;
  firmware_update_state: string;
}

export interface FirmwareOverview {
  devices: FirmwareDevice[];
  summary: {
    total_devices: number;
    firmware_updatable: number;
  };
}
