"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_MIME_MAP = exports.ALLOWED_EXTENSIONS = void 0;
exports.ensureUploadDir = ensureUploadDir;
exports.sanitizeOriginalFileName = sanitizeOriginalFileName;
exports.validateUploadMeta = validateUploadMeta;
exports.saveUploadedBuffer = saveUploadedBuffer;
exports.resolveSafeUploadPath = resolveSafeUploadPath;
const crypto_1 = __importDefault(require("crypto"));
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const env_1 = require("../config/env");
const errors_1 = require("./errors");
exports.ALLOWED_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx"]);
exports.ALLOWED_MIME_MAP = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};
async function ensureUploadDir() {
    await promises_1.default.mkdir(env_1.env.uploadDirAbsolute, { recursive: true });
}
function sanitizeOriginalFileName(fileName) {
    const base = path_1.default.basename(fileName).replace(/[^\w.\- ()]/g, "_").trim();
    return base.slice(0, 180) || "berkas";
}
function validateUploadMeta(fileName, sizeBytes) {
    const safeName = sanitizeOriginalFileName(fileName);
    const ext = path_1.default.extname(safeName).toLowerCase();
    if (!exports.ALLOWED_EXTENSIONS.has(ext)) {
        throw errors_1.AppError.badRequest("Format berkas tidak didukung. Gunakan PDF, DOC, DOCX, PPT, atau PPTX.");
    }
    if (sizeBytes > env_1.env.maxUploadBytes) {
        throw errors_1.AppError.badRequest(`Ukuran berkas melebihi batas maksimal ${env_1.env.MAX_UPLOAD_MB} MB.`);
    }
    const expectedMime = exports.ALLOWED_MIME_MAP[ext] ?? "application/octet-stream";
    return { ext, safeName, expectedMime };
}
async function saveUploadedBuffer(fileName, buffer) {
    const { ext, safeName, expectedMime } = validateUploadMeta(fileName, buffer.length);
    await ensureUploadDir();
    const storedFileName = `${crypto_1.default.randomUUID()}${ext}`;
    const fullPath = resolveSafeUploadPath(storedFileName);
    await promises_1.default.writeFile(fullPath, buffer);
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
function resolveSafeUploadPath(storedFileName) {
    const safeBase = path_1.default.basename(storedFileName);
    const resolved = path_1.default.resolve(env_1.env.uploadDirAbsolute, safeBase);
    const rootWithSep = env_1.env.uploadDirAbsolute.endsWith(path_1.default.sep)
        ? env_1.env.uploadDirAbsolute
        : env_1.env.uploadDirAbsolute + path_1.default.sep;
    if (!resolved.startsWith(rootWithSep)) {
        throw errors_1.AppError.badRequest("Nama berkas tidak valid.");
    }
    return resolved;
}
//# sourceMappingURL=upload.js.map