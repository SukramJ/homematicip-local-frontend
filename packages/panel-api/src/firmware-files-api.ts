import type { FirmwareFile, FirmwareFileChange, FirmwareOffer, HomeAssistant } from "./types";

export async function listFirmwareFiles(
  hass: HomeAssistant,
  entryId: string,
): Promise<FirmwareFile[]> {
  const result = await hass.callWS<{ files: FirmwareFile[] }>({
    type: "homematicip_local/ccu/list_firmware_files",
    entry_id: entryId,
  });
  return result.files;
}

/** The changelog of a stored file, empty when it has none. */
export async function getFirmwareChangelog(
  hass: HomeAssistant,
  entryId: string,
  fileId: string,
): Promise<string> {
  const result = await hass.callWS<{ text: string }>({
    type: "homematicip_local/ccu/get_firmware_changelog",
    entry_id: entryId,
    file_id: fileId,
  });
  return result.text;
}

/**
 * Store a file on the CCU. It goes to Home Assistant's `file_upload` view, as
 * the WebSocket connection is not made for files; the command names the id.
 */
export async function uploadFirmwareFile(
  hass: HomeAssistant,
  entryId: string,
  file: File,
): Promise<FirmwareFileChange> {
  if (!hass.fetchWithAuth) throw new Error("fetchWithAuth is not available");
  const body = new FormData();
  body.append("file", file);
  const response = await hass.fetchWithAuth("/api/file_upload", { method: "POST", body });
  if (response.status === 413) throw { code: "too_large", message: "File is too large" };
  if (!response.ok) throw new Error(`Upload failed: HTTP ${response.status}`);
  const { file_id: uploadId } = (await response.json()) as { file_id: string };
  return hass.callWS<FirmwareFileChange>({
    type: "homematicip_local/ccu/upload_firmware_file",
    entry_id: entryId,
    upload_id: uploadId,
  });
}

export async function deleteFirmwareFile(
  hass: HomeAssistant,
  entryId: string,
  fileId: string,
): Promise<FirmwareFileChange> {
  return hass.callWS<FirmwareFileChange>({
    type: "homematicip_local/ccu/delete_firmware_file",
    entry_id: entryId,
    file_id: fileId,
  });
}

/** Newer firmware from eQ-3, whose server is asked for every call: only on a user's click. */
export async function listFirmwareOffers(
  hass: HomeAssistant,
  entryId: string,
): Promise<FirmwareOffer[]> {
  const result = await hass.callWS<{ offers: FirmwareOffer[] }>({
    type: "homematicip_local/ccu/list_firmware_offers",
    entry_id: entryId,
  });
  return result.offers;
}

/** Have an offer fetched from eQ-3 and stored on the CCU. */
export async function downloadFirmwareOffer(
  hass: HomeAssistant,
  entryId: string,
  name: string,
): Promise<FirmwareFileChange> {
  return hass.callWS<FirmwareFileChange>({
    type: "homematicip_local/ccu/download_firmware_offer",
    entry_id: entryId,
    name,
  });
}
