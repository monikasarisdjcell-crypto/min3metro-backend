import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/errors";

interface MysqlLikeError {
  errno?: number;
  code?: string;
  sqlMessage?: string;
}

export function globalErrorHandler(
  error: FastifyError | AppError | ZodError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): void {
  if (error instanceof AppError) {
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

  if (error instanceof ZodError) {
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

  const mysqlErr = error as MysqlLikeError;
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
        message: `Ukuran berkas melebihi batas maksimal ${env.MAX_UPLOAD_MB} MB.`
      }
    });
    return;
  }

  request.log.error(error);

  const statusCode =
    "statusCode" in error && typeof error.statusCode === "number"
      ? error.statusCode
      : 500;

  reply.status(statusCode).send({
    success: false,
    error: {
      code: statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
      message:
        statusCode >= 500 && env.NODE_ENV === "production"
          ? "Terjadi kesalahan pada server."
          : error.message
    }
  });
}
