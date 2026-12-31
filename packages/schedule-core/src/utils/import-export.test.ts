import { ImportFileTooLargeError, MAX_IMPORT_FILE_BYTES, readImportFile } from "./import-export";

const fileOf = (size: number) => ({ size, text: jest.fn(async () => "{}") });

describe("readImportFile", () => {
  it("returns the text of a file up to the limit", async () => {
    await expect(readImportFile(fileOf(MAX_IMPORT_FILE_BYTES))).resolves.toBe("{}");
  });

  it("refuses a larger file without reading it", async () => {
    const file = fileOf(MAX_IMPORT_FILE_BYTES + 1);

    await expect(readImportFile(file)).rejects.toBeInstanceOf(ImportFileTooLargeError);
    expect(file.text).not.toHaveBeenCalled();
  });
});
