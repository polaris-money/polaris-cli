import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_MAX_BYTES,
  checkAttachment,
  detectAttachmentType,
} from "../src/attachments";

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

describe("attachments", () => {
  it("checks type and size before uploading", () => {
    const type = "application/pdf";
    expect(checkAttachment({ type, size: ATTACHMENT_MAX_BYTES })).toBeNull();
    expect(checkAttachment({ type, size: ATTACHMENT_MAX_BYTES + 1 })).toBe(
      "file_too_large",
    );
    expect(checkAttachment({ type: "text/html", size: 1 })).toBe(
      "invalid_file",
    );
  });

  it("detects the type from the content", () => {
    expect(detectAttachmentType(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(detectAttachmentType(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(detectAttachmentType(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(detectAttachmentType(bytes("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(detectAttachmentType(bytes("RIFF1234WAVE"))).toBeNull();
    expect(detectAttachmentType(bytes("<html>"))).toBeNull();
    expect(detectAttachmentType(new Uint8Array())).toBeNull();
  });
});
