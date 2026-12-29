"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLE_DISPLAY_NAMES = void 0;
exports.toPublicUser = toPublicUser;
exports.ROLE_DISPLAY_NAMES = {
    kepala: "Kepala Sekolah",
    guru: "Guru",
    operator: "Operator"
};
function toPublicUser(user) {
    return {
        id: user.id,
        pegawaiId: user.pegawaiId,
        pegawaiName: user.pegawaiName,
        username: user.username,
        name: user.name,
        role: user.role,
        roleName: user.roleName,
        status: user.status,
        loginTerakhir: user.loginTerakhir
    };
}
//# sourceMappingURL=domain.js.map