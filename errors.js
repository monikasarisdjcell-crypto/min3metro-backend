"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppError = void 0;
class AppError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, message, code = "APP_ERROR", details) {
        super(message);
        this.name = "AppError";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }
    static badRequest(message, details) {
        return new AppError(400, message, "BAD_REQUEST", details);
    }
    static unauthorized(message = "Autentikasi diperlukan.") {
        return new AppError(401, message, "UNAUTHORIZED");
    }
    static forbidden(message = "Anda tidak memiliki akses ke sumber daya ini.") {
        return new AppError(403, message, "FORBIDDEN");
    }
    static notFound(message = "Data tidak ditemukan.") {
        return new AppError(404, message, "NOT_FOUND");
    }
    static conflict(message) {
        return new AppError(409, message, "CONFLICT");
    }
    static notImplemented(message) {
        return new AppError(501, message, "NOT_IMPLEMENTED");
    }
}
exports.AppError = AppError;
//# sourceMappingURL=errors.js.map