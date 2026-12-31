/**
 * Import/export utilities for schedule data.
 */

/**
 * Download data as a JSON file.
 */
export function downloadJson(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Largest file an import reads. An assumption, not a device limit: exported
 * schedules and channel configurations are a few kilobytes long.
 */
export const MAX_IMPORT_FILE_BYTES = 1024 * 1024;

export class ImportFileTooLargeError extends Error {
  constructor() {
    super(`The file is larger than ${MAX_IMPORT_FILE_BYTES} bytes`);
    this.name = "ImportFileTooLargeError";
  }
}

/** The text of a file picked for an import; rejects one above the limit unread. */
export async function readImportFile(file: Pick<File, "size" | "text">): Promise<string> {
  if (file.size > MAX_IMPORT_FILE_BYTES) throw new ImportFileTooLargeError();
  return file.text();
}

/**
 * Read a JSON file selected by the user.
 */
export function readJsonFile(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        reject(new Error("No file selected"));
        return;
      }
      try {
        const text = await readImportFile(file);
        resolve(JSON.parse(text));
      } catch {
        reject(new Error("Invalid JSON file"));
      }
    };
    input.click();
  });
}
