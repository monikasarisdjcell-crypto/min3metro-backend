"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAuthRoutes = registerAuthRoutes;
const zod_1 = require("zod");
const env_1 = require("../config/env");
const auth_1 = require("../middlewares/auth");
const loginSchema = zod_1.z.object({
    username: zod_1.z.string().trim().min(1, "Username wajib diisi."),
    password: zod_1.z.string().min(1, "Password wajib diisi.")
});
function registerAuthRoutes(app, authService, auditService) {
    app.post("/api/auth/login", async (request, reply) => {
        const body = loginSchema.parse(request.body);
        const { user, jwtPayload } = await authService.verifyCredentials(body.username, body.password);
        const token = app.jwt.sign(jwtPayload, { expiresIn: env_1.env.JWT_EXPIRES_IN });
        return reply.send({
            success: true,
            data: {
                token,
                expiresIn: env_1.env.JWT_EXPIRES_IN,
                user
            }
        });
    });
    app.get("/api/auth/me", { preHandler: [auth_1.requireAuth] }, async (request) => {
        return {
            success: true,
            data: {
                user: request.user
            }
        };
    });
    app.post("/api/auth/logout", { preHandler: [auth_1.requireAuth] }, async (request) => {
        await auditService.log({
            accountId: request.user.id,
            username: request.user.username,
            action: "Logout dari sistem",
            entityName: "akun_pengguna",
            affectedId: request.user.id,
            note: request.user.roleName
        });
        return {
            success: true,
            data: { message: "Berhasil keluar dari sistem." }
        };
    });
}
//# sourceMappingURL=auth.routes.js.map