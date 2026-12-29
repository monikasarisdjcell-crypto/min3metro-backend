"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalErrorHandler = globalErrorHandler;
const zod_1 = require("zod");
const env_1 = require("../config/env");
const errors_1 = require("../utils/errors");
function globalErrorHandler(error, request, reply) {
    if (error instanceof errors_1.AppError) {
        reply.status(error.statusCode).send({
            success: false,
            error: {
                code: error.code,
                message: error.message,
                ...(error.details !== undefined ? { details: error.details } : {})
            }
        });
        return;
    }
    if (error instanceof zod_1.ZodError) {
        reply.status(400).send({
            success: false,
            error: {
                code: "VALIDATION_ERROR",
                message: "Data permintaan tidak valid.",
                details: error.flatten().fieldErrors
            }
        });
        return;
    }
    const mysqlErr = error;
    if (mysqlErr && typeof mysqlErr.errno === "number") {
        if (mysqlErr.errno === 1451 || mysqlErr.code === "ER_ROW_IS_REFERENCED_2") {
            reply.status(409).send({
                success: false,
                error: {
                    code: "FK_RESTRICT_CONFLICT",
                    message: "Data masih digunakan oleh relasi tabel lain sehingga tidak dapat dihapus. Nonaktifkan status jika tersedia."
                }
            });
            return;
        }
        if (mysqlErr.errno === 1062 || mysqlErr.code === "ER_DUP_ENTRY") {
            reply.status(409).send({
                success: false,
                error: {
                    code: "DUPLICATE_ENTRY",
                    message: "Data duplikat: nilai unik tersebut sudah terdaftar di database."
                }
            });
            return;
        }
        if (mysqlErr.errno === 1452 || mysqlErr.code === "ER_NO_REFERENCED_ROW_2") {
            reply.status(400).send({
                success: false,
                error: {
                    code: "FK_NOT_FOUND",
                    message: "Referensi data terkait tidak ditemukan di database."
                }
            });
            return;
        }
    }
    if ("code" in error && error.code === "FST_REQ_FILE_TOO_LARGE") {
        reply.status(413).send({
            success: false,
            error: {
                code: "FILE_TOO_LARGE",
                message: `Ukuran berkas melebihi batas maksimal ${env_1.env.MAX_UPLOAD_MB} MB.`
            }
        });
        return;
    }
    request.log.error(error);
    const statusCode = "statusCode" in error && typeof error.statusCode === "number"
        ? error.statusCode
        : 500;
    reply.status(statusCode).send({
        success: false,
        error: {
            code: statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
            message: statusCode >= 500 && env_1.env.NODE_ENV === "production"
                ? "Terjadi kesalahan pada server."
                : error.message
        }
    });
}
//# sourceMappingURL=errorHandler.js.map