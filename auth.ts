import { FastifyReply, FastifyRequest } from "fastify";
import { UserRole } from "../types/domain";
import { AppError } from "../utils/errors";

export async function requireAuth(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    throw AppError.unauthorized("Token tidak valid atau sesi telah berakhir.");
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireAuth(request, reply);
    if (!allowedRoles.includes(request.user.role)) {
      throw AppError.forbidden(
        "Peran akun Anda tidak memiliki izin untuk aksi ini."
      );
    }
  };
}

