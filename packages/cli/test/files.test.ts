import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { isFileId, readAttachment } from "../src/files";

const dir = mkdtempSync(join(tmpdir(), "polaris-cli-"));
afterAll(() => rmSync(dir, { recursive: true }));
const write = (name: string, data: string | Uint8Array) => {
  writeFileSync(join(dir, name), data);
  return join(dir, name);
};

describe("files", () => {
  it("reads a receipt, named after the file", () => {
    const file = readAttachment(write("invoice.pdf", "%PDF-1.7 test"));
    expect(file.name).toBe("invoice.pdf");
    expect(file.data.toString()).toBe("%PDF-1.7 test");
  });

  it("refuses what the server would, before uploading", () => {
    expect(() => readAttachment(join(dir, "nope.pdf"))).toThrow("No such file");
    expect(() => readAttachment(dir)).toThrow("Not a file");
    expect(() => readAttachment(write("fake.pdf", "<html>"))).toThrow(
      "Only PDF",
    );
    expect(() =>
      readAttachment(write("big.pdf", new Uint8Array(4 * 1024 * 1024 + 1))),
    ).toThrow("up to 4 MB");
  });

  it("tells uploaded file IDs from paths", () => {
    expect(isFileId("Ab3dEf6hIj9lMn2pQr5t")).toBe(true);
    expect(isFileId("invoice.pdf")).toBe(false);
    expect(isFileId("./Ab3dEf6hIj9lMn2pQr5t")).toBe(false);
  });
});
