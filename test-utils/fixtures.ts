/**
 * Typed builders for the payloads the backend sends over the WebSocket API.
 *
 * Each builder returns a complete, valid object and merges the overrides a test
 * cares about, so a test states only what is relevant to it. Because the return
 * types come from `@hmip/panel-api`, a backend contract change breaks the
 * fixtures at compile time instead of producing silently wrong test data.
 */
import type {
  ChannelInfo,
  DeviceInfo,
  FeatureCatalog,
  FeatureOverview,
  FormParameter,
  FormSchema,
  FormSection,
  MaintenanceData,
  UserPermissions,
} from "@hmip/panel-api";

export function maintenance(overrides: Partial<MaintenanceData> = {}): MaintenanceData {
  return {
    unreach: false,
    low_bat: false,
    dutycycle: false,
    config_pending: false,
    ...overrides,
  };
}

export function channelInfo(overrides: Partial<ChannelInfo> = {}): ChannelInfo {
  return {
    address: "VCU0000001:1",
    channel_type: "SWITCH_VIRTUAL_RECEIVER",
    channel_type_label: "Switch",
    paramset_keys: ["MASTER", "VALUES"],
    ...overrides,
  };
}

export function deviceInfo(overrides: Partial<DeviceInfo> = {}): DeviceInfo {
  return {
    address: "VCU0000001",
    interface: "HmIP-RF",
    interface_id: "ccu-HmIP-RF",
    model: "HmIP-BSM",
    model_description: "Brand Switch and Meter Actuator",
    name: "Living Room Switch",
    firmware: "1.16.6",
    channels: [channelInfo()],
    maintenance: maintenance(),
    ...overrides,
  };
}

export function formParameter(overrides: Partial<FormParameter> = {}): FormParameter {
  return {
    id: "GLOBAL_BUTTON_LOCK",
    label: "Global button lock",
    type: "boolean",
    widget: "switch",
    current_value: false,
    writable: true,
    modified: false,
    ...overrides,
  };
}

export function formSection(overrides: Partial<FormSection> = {}): FormSection {
  return {
    id: "general",
    title: "General",
    parameters: [formParameter()],
    ...overrides,
  };
}

export function formSchema(overrides: Partial<FormSchema> = {}): FormSchema {
  const sections = overrides.sections ?? [formSection()];
  const parameters = sections.flatMap((section) => section.parameters);
  return {
    channel_address: "VCU0000001:1",
    channel_type: "SWITCH_VIRTUAL_RECEIVER",
    channel_type_label: "Switch",
    total_parameters: parameters.length,
    writable_parameters: parameters.filter((parameter) => parameter.writable).length,
    ...overrides,
    sections,
  };
}

export function userPermissions(overrides: Partial<UserPermissions> = {}): UserPermissions {
  return {
    is_admin: true,
    permissions: [],
    backend: "CCU",
    ...overrides,
  };
}

/**
 * A small feature catalog in the shape openccu-data ships: OpenCCU on both
 * paths, CCU-Jack direct only; two groups, one conditional cell.
 */
export function featureCatalog(overrides: Partial<FeatureCatalog> = {}): FeatureCatalog {
  return {
    schema_version: 1,
    paths: {
      direct: { name: { en: "Direct (aiohomematic)", de: "Direkt (aiohomematic)" } },
      loom: { name: { en: "Via openccu-loom", de: "Über openccu-loom" } },
    },
    variants: {
      openccu: { name: { en: "OpenCCU", de: "OpenCCU" }, paths: ["direct", "loom"] },
      ccu_jack: { name: { en: "CCU-Jack", de: "CCU-Jack" }, paths: ["direct"] },
    },
    features: [
      {
        key: "hub.sysvars",
        group: "hub",
        origin: "loom",
        delivery: "poll",
        name: { en: "System variables", de: "Systemvariablen" },
        support: {
          "openccu/direct": { status: "supported" },
          "openccu/loom": { status: "supported" },
          "ccu_jack/direct": { status: "unsupported" },
        },
      },
      {
        key: "hub.sysvars.push",
        group: "hub",
        origin: "loom",
        delivery: "push",
        name: { en: "Pushed system variable values", de: "Gepushte Systemvariablen-Werte" },
        support: {
          "openccu/direct": {
            status: "conditional",
            requires: [
              {
                kind: "capability",
                value: "valuechange",
                note: { en: "OpenCCU nightly", de: "OpenCCU nightly" },
              },
            ],
          },
          "openccu/loom": { status: "supported" },
          "ccu_jack/direct": { status: "unsupported" },
        },
      },
      {
        key: "device.values.push",
        group: "device",
        origin: "catalog",
        delivery: "push",
        name: { en: "Pushed device values", de: "Gepushte Gerätewerte" },
        support: {
          "openccu/direct": { status: "supported" },
          "openccu/loom": { status: "supported" },
          "ccu_jack/direct": { status: "supported" },
        },
      },
    ],
    ...overrides,
  };
}

/** The feature overview of an OpenCCU on the direct path. */
export function featureOverview(overrides: Partial<FeatureOverview> = {}): FeatureOverview {
  return {
    backend: "CCU",
    variant: "openccu",
    path: "direct",
    ccu_type: "OpenCCU",
    is_ha_app: false,
    version: "3.89.14",
    interfaces: ["BidCos-RF", "HmIP-RF"],
    polled_interfaces: [],
    value_change_supported: null,
    features: [
      {
        key: "hub.sysvars",
        available: true,
        reason: null,
        delivery: "poll",
        poll_interval_s: 30,
        unlock: [],
      },
      {
        key: "hub.sysvars.push",
        available: false,
        reason: "not_configured",
        delivery: "push",
        unlock: [
          { kind: "config", value: "SYSVAR_VALUE_CHANGE" },
          { kind: "path", value: "loom" },
        ],
      },
      { key: "device.values.push", available: true, reason: null, delivery: "push", unlock: [] },
    ],
    catalog: featureCatalog(),
    ...overrides,
  };
}
