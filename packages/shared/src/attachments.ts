/**
 * Files (receipts, invoices) attached to a transaction. Only the account's
 * members see them, never the other side of the payment.
 */

/** Under Vercel's 4.5 MB request body limit. */
export const ATTACHMENT_MAX_MB = 4;
export const ATTACHMENT_MAX_BYTES = ATTACHMENT_MAX_MB * 1024 * 1024;
/** Files per transaction. */
export const ATTACHMENTS_MAX = 10;
export const ATTACHMENT_NAME_MAX = 120;
/** A file uploaded on its own is deleted if it isn't attached by then. */
export const UPLOAD_TTL_HOURS = 24;
/** Uploads one person or agent can have waiting to be attached. */
export const UPLOADS_MAX = 50;

export const ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];

export interface Attachment {
  id: string;
  name: string;
  contentType: AttachmentType;
  /** Bytes. */
  size: number;
  /** Who added it; null when they've deleted their profile. */
  addedBy: string | null;
  createdAt: string;
  /** Whether the caller can remove it (who added it, and admins). */
  canRemove: boolean;
}

/** POST /api/attachments: a file to attach to a transaction later. */
export interface UploadedFile {
  id: string;
  name: string;
  contentType: AttachmentType;
  /** Bytes. */
  size: number;
  /** When it's deleted, unless it's attached before. */
  expiresAt: string;
}

/** GET /api/attachments/{id}: a private link that stops working soon. */
export interface AttachmentLink {
  url: string;
}

export type AttachmentError =
  | "invalid_file"
  | "file_too_large"
  | "too_many_files"
  | "too_many_uploads"
  | "already_attached"
  | "uploads_unavailable";

/** Why a picked file can't be attached, before uploading it. */
export function checkAttachment(file: {
  type: string;
  size: number;
}): AttachmentError | null {
  if (!ATTACHMENT_TYPES.includes(file.type as AttachmentType)) {
    return "invalid_file";
  }
  return file.size > ATTACHMENT_MAX_BYTES ? "file_too_large" : null;
}

/** The `Attachments` message key explaining an error code. */
export function attachmentErrorKey(code: string) {
  switch (code) {
    case "invalid_file":
      return "errorType";
    case "file_too_large":
      return "errorSize";
    case "too_many_files":
      return "errorCount";
    case "uploads_unavailable":
      return "errorUnavailable";
    default:
      return "errorGeneric";
  }
}

const startsWith = (bytes: Uint8Array, magic: number[], offset = 0) =>
  magic.every((b, i) => bytes[offset + i] === b);

/** The file's real type from its first bytes, or null if it isn't allowed. */
export function detectAttachmentType(bytes: Uint8Array): AttachmentType | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "application/pdf"; // %PDF-
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && // RIFF....WEBP
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return "image/webp";
  }
  return null;
}
