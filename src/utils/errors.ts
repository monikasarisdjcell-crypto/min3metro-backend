export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    message: string,
    code = "APP_ERROR",
    details?: unknown
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError(400, message, "BAD_REQUEST", details);
  }

  static unauthorized(message = "Autentikasi diperlukan."): AppError {
    return new AppError(401, message, "UNAUTHORIZED");
  }

  static forbidden(message = "Anda tidak memiliki akses ke sumber daya ini."): AppError {
    return new AppError(403, message, "FORBIDDEN");
  }

  static notFound(message = "Data tidak ditemukan."): AppError {
    return new AppError(404, message, "NOT_FOUND");
  }

  static conflict(message: string): AppError {
    return new AppError(409, message, "CONFLICT");
  }

  static notImplemented(message: string): AppError {
    return new AppError(501, message, "NOT_IMPLEMENTED");
  }
}

