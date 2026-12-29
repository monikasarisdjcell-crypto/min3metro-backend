"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireRole = requireRole;
const errors_1 = require("../utils/errors");
async function requireAuth(request, _reply) {
    try {
        await request.jwtVerify();
    }
    catch {
        throw errors_1.AppError.unauthorized("Token tidak valid atau sesi telah berakhir.");
    }
}
function requireRole(...allowedRoles) {
    return async (request, reply) => {
        await requireAuth(request, reply);
        if (!allowedRoles.includes(request.user.role)) {
            throw errors_1.AppError.forbidden("Peran akun Anda tidak memiliki izin untuk aksi ini.");
        }
    };
}
//# sourceMappingURL=auth.js.map