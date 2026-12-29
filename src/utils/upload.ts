import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { env } from "../config/env";
import { AppError } from "./errors";

export const ALLOWED_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx"]);

export const ALLOWED_MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};

export interface SavedUpload {
  originalName: string;
  storedFileName: string;
  mimeType: string;
  size: number;
}

export async function ensureUploadDir(): Promise<void> {
  await fs.mkdir(env.uploadDirAbsolute, { recursive: true });
}

export function sanitizeOriginalFileName(fileName: string): string {
  const base = path.basename(fileName).replace(/[^\w.\- ()]/g, "_").trim();
  return base.slice(0, 180) || "berkas";
}

export function validateUploadMeta(fileName: string, sizeBytes: number): { ext: string; safeName: string; expectedMime: string } {
  const safeName = sanitizeOriginalFileName(fileName);
  const ext = path.extname(safeName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw AppError.badRequest(
      "Format berkas tidak didukung. Gunakan PDF, DOC, DOCX, PPT, atau PPTX."
    );
  }

  if (sizeBytes > env.maxUploadBytes) {
    throw AppError.badRequest(
      `Ukuran berkas melebihi batas maksimal ${env.MAX_UPLOAD_MB} MB.`
    );
  }

  const expectedMime = ALLOWED_MIME_MAP[ext] ?? "application/octet-stream";
  return { ext, safeName, expectedMime };
}

export async function saveUploadedBuffer(fileName: string, buffer: Buffer): Promise<SavedUpload> {
  const { ext, safeName, expectedMime } = validateUploadMeta(fileName, buffer.length);
  await ensureUploadDir();

  const storedFileName = `${crypto.randomUUID()}${ext}`;
  const fullPath = resolveSafeUploadPath(storedFileName);
  await fs.writeFile(fullPath, buffer);

  return {
    originalName: safeName,
    storedFileName,
    mimeType: expectedMime,
    size: buffer.length
  };
}

/**
 * Mencegah path traversal saat membaca/mengunduh berkas dari uploads/.
 */
export function resolveSafeUploadPath(storedFileName: string): string {
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(env.uploadDirAbsolute, safeBase);
  const rootWithSep = env.uploadDirAbsolute.endsWith(path.sep)
    ? env.uploadDirAbsolute
    : env.uploadDirAbsolute + path.sep;

  if (!resolved.startsWith(rootWithSep)) {
    throw AppError.badRequest("Nama berkas tidak valid.");
  }

  return resolved;
}

