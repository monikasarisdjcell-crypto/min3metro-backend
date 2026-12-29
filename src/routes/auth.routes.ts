import { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env";
import { requireAuth } from "../middlewares/auth";
import { AuditService } from "../services/auditService";
import { AuthService } from "../services/authService";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi."),
  password: z.string().min(1, "Password wajib diisi.")
});

export function registerAuthRoutes(
  app: FastifyInstance,
  authService: AuthService,
  auditService: AuditService
): void {
  app.post("/api/auth/login", async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const { user, jwtPayload } = await authService.verifyCredentials(
      body.username,
      body.password
    );

    const token = app.jwt.sign(jwtPayload, { expiresIn: env.JWT_EXPIRES_IN });

    return reply.send({
      success: true,
      data: {
        token,
        expiresIn: env.JWT_EXPIRES_IN,
        user
      }
    });
  });

  app.get("/api/auth/me", { preHandler: [requireAuth] }, async (request) => {
    return {
      success: true,
      data: {
        user: request.user
      }
    };
  });

  app.post("/api/auth/logout", { preHandler: [requireAuth] }, async (request) => {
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
