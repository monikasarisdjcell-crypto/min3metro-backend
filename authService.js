"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const domain_1 = require("../types/domain");
const errors_1 = require("../utils/errors");
class AuthService {
    userRepo;
    auditService;
    constructor(userRepo, auditService) {
        this.userRepo = userRepo;
        this.auditService = auditService;
    }
    async verifyCredentials(username, password) {
        const account = await this.userRepo.findByUsername(username);
        if (!account) {
            await this.auditService.log({
                username,
                action: "Percobaan login gagal",
                entityName: "akun_pengguna",
                result: "gagal",
                note: "Username tidak ditemukan"
            });
            throw errors_1.AppError.unauthorized("Username atau password tidak sesuai.");
        }
        const passwordValid = await bcryptjs_1.default.compare(password, account.passwordHash);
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
            throw errors_1.AppError.unauthorized("Username atau password tidak sesuai.");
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
            throw errors_1.AppError.forbidden("Akun ini sedang dinonaktifkan oleh Operator.");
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
            user: (0, domain_1.toPublicUser)(refreshed),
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
exports.AuthService = AuthService;
//# sourceMappingURL=authService.js.map