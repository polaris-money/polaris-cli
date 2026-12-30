import { existsSync, readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import {
  ApiError,
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_MB,
  detectAttachmentType,
} from "@polaris/shared";
import { accessToken, CliError } from "./oauth";

/** Reads a receipt or invoice, checking what the server would refuse. */
export function readAttachment(path: string): { name: string; data: Buffer } {
  if (!existsSync(path)) throw new CliError(`No such file: ${path}`);
  const stat = statSync(path);
  if (!stat.isFile()) throw new CliError(`Not a file: ${path}`);
  if (stat.size > ATTACHMENT_MAX_BYTES) {
    throw new CliError(`Files can be up to ${ATTACHMENT_MAX_MB} MB: ${path}`);
  }
  const data = readFileSync(path);
  if (!detectAttachmentType(data)) {
    throw new CliError(`Only PDF, JPEG, PNG and WebP files work: ${path}`);
  }
  return { name: basename(path), data };
}

/** What `polaris attach` was given: a file on disk, or an uploaded file's ID. */
export function isFileId(arg: string): boolean {
  return /^[A-Za-z0-9]{20}$/.test(arg) && !existsSync(arg);
}

/** Sends a file as multipart (createApi only sends JSON). */
export async function postFile<T>(
  baseUrl: string,
  path: string,
  file: { name: string; data: Buffer },
): Promise<T> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.data)]), file.name);
  form.append("name", file.name);
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(baseUrl)}` },
    body: form,
  });
  const body = (await res.json().catch(() => null)) as {
    error?: string;
  } | null;
  if (!res.ok) throw new ApiError(res.status, body?.error ?? "unknown");
  return body as T;
}
