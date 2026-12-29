import bcrypt from "bcryptjs";
import { JwtUserPayload, PublicUser, toPublicUser } from "../types/domain";
import { UserRepository } from "../types/repositories";
import { AppError } from "../utils/errors";
import { AuditService } from "./auditService";

export class AuthService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly auditService: AuditService
  ) {}

  async verifyCredentials(
    username: string,
    password: string
  ): Promise<{ user: PublicUser; jwtPayload: JwtUserPayload }> {
    const account = await this.userRepo.findByUsername(username);
    if (!account) {
      await this.auditService.log({
        username,
        action: "Percobaan login gagal",
        entityName: "akun_pengguna",
        result: "gagal",
        note: "Username tidak ditemukan"
      });
      throw AppError.unauthorized("Username atau password tidak sesuai.");
    }

    const passwordValid = await bcrypt.compare(password, account.passwordHash);
    if (!passwordValid) {
      await this.auditService.log({
        accountId: account.id,
        username,
        action: "Percobaan login gagal",
        entityName: "akun_pengguna",
        affectedId: account.id,
        result: "gagal",
        note: "Password tidak sesuai"
      });
      throw AppError.unauthorized("Username atau password tidak sesuai.");
    }

    if (account.status !== "aktif") {
      await this.auditService.log({
        accountId: account.id,
        username,
        action: "Login ditolak",
        entityName: "akun_pengguna",
        affectedId: account.id,
        result: "gagal",
        note: "Akun nonaktif"
      });
      throw AppError.forbidden("Akun ini sedang dinonaktifkan oleh Operator.");
    }

    await this.userRepo.touchLastLogin(account.id);
    const refreshed = (await this.userRepo.findById(account.id)) ?? account;

    await this.auditService.log({
      accountId: refreshed.id,
      username: refreshed.username,
      action: "Login ke sistem",
      entityName: "akun_pengguna",
      affectedId: refreshed.id,
      note: refreshed.roleName
    });

    return {
      user: toPublicUser(refreshed),
      jwtPayload: {
        id: refreshed.id,
        pegawaiId: refreshed.pegawaiId,
        username: refreshed.username,
        name: refreshed.name,
        role: refreshed.role,
        roleName: refreshed.roleName
      }
    };
  }
}
