// Types
export type {
  HassEntity,
  HomeAssistant,
  MaintenanceData,
  DeviceInfo,
  ChannelInfo,
  FormSchema,
  FormSection,
  FormParameter,
  SubsetOption,
  SubsetGroup,
  PutResult,
  SessionState,
  SessionUndoRedoResult,
  SessionSaveResult,
  ExportResult,
  ImportResult,
  HistoryEntry,
  HistoryResult,
  LinkInfo,
  LinkableChannel,
  ResolvedProfile,
  LinkProfilesResponse,
  ScheduleDeviceInfo,
  ClimateScheduleData,
  DeviceScheduleData,
  UserPermissions,
  SystemHealthData,
  ThrottleStats,
  IncidentSummary,
  IncidentsResult,
  DeviceStatistics,
  LocalizedText,
  FeatureDelivery,
  FeatureCatalogCell,
  FeatureCatalogFeature,
  FeatureCatalogVariant,
  FeatureCatalog,
  FeatureUnlock,
  FeatureState,
  FeatureOverview,
  InboxDevice,
  ServiceMessage,
  AlarmMessage,
  SystemInformation,
  BackupResult,
  InstallModeInfo,
  InstallModeStatus,
  SignalQualityDevice,
  FirmwareDevice,
  FirmwareOverview,
  FirmwareFile,
  FirmwareFileChange,
  FirmwareOffer,
} from "./types";

export { BACKEND_LOOM } from "./types";

// Errors
export { asError, errorMessage, isUnauthorized } from "./error-message";

// Config API
export {
  LINKABLE_INTERFACES,
  getDeviceIconUrl,
  listDevices,
  getFormSchema,
  putParamset,
  sessionOpen,
  sessionSet,
  sessionUndo,
  sessionRedo,
  sessionSave,
  sessionDiscard,
  exportParamset,
  importParamset,
  getChangeHistory,
  clearChangeHistory,
  listDeviceLinks,
  getLinkFormSchema,
  putLinkParamset,
  addLink,
  removeLink,
  getLinkableChannels,
  getLinkProfiles,
  testLinkProfile,
  determineParameter,
  listScheduleDevices,
  getClimateSchedule,
  setClimateScheduleWeekday,
  setClimateActiveProfile,
  getDeviceSchedule,
  setDeviceSchedule,
  setScheduleEnabled,
  reloadDeviceConfig,
  getUserPermissions,
} from "./config-api";

// openccu-loom device editor relay
export type {
  LoomEditorManifest,
  LoomEditorRequest,
  LoomEditorResponse,
  LoomEditorTransport,
} from "./loom-editor-api";
export {
  getLoomEditorManifest,
  loomEditorRequest,
  createLoomEditorTransport,
  subscribeLoomEditorStream,
} from "./loom-editor-api";

// Integration API
export {
  getSystemHealth,
  getCommandThrottleStats,
  getIncidents,
  clearIncidents,
  clearCache,
  getDeviceStatistics,
  getFeatureOverview,
} from "./integration-api";

// Radio Levels
export type { RadioLevel } from "./radio-levels";
export { loadEntryEntityIds, getRadioLevels, dcLevelClass, csLevelClass } from "./radio-levels";

// CCU API
export {
  getSystemInformation,
  createBackup,
  getInstallModeStatus,
  triggerInstallMode,
  getSignalQuality,
  getFirmwareOverview,
  refreshFirmwareData,
  updateDeviceFirmware,
  getInboxDevices,
  acceptInboxDevice,
  getServiceMessages,
  acknowledgeServiceMessage,
  getAlarmMessages,
  acknowledgeAlarmMessage,
} from "./ccu-api";

// Device firmware files
export {
  listFirmwareFiles,
  getFirmwareChangelog,
  uploadFirmwareFile,
  deleteFirmwareFile,
  listFirmwareOffers,
  downloadFirmwareOffer,
} from "./firmware-files-api";
