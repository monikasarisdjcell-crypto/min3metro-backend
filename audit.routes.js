"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAuditRoutes = registerAuditRoutes;
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const csv_1 = require("../utils/csv");
const time_1 = require("../utils/time");
const auditQuerySchema = zod_1.z.object({
    date: zod_1.z.string().trim().optional(),
    result: zod_1.z.string().trim().optional(),
    search: zod_1.z.string().trim().optional()
});
/**
 * Audit log bersifat read-only: sengaja TIDAK menyediakan endpoint POST/PUT/DELETE.
 */
function registerAuditRoutes(app, repos) {
    app.get("/api/audit-logs", { preHandler: [(0, auth_1.requireRole)("kepala", "operator")] }, async (request) => {
        const q = auditQuerySchema.parse(request.query);
        const data = await repos.auditLogs.findAll(q);
        return { success: true, data };
    });
    app.get("/api/audit-logs/export", { preHandler: [(0, auth_1.requireRole)("kepala", "operator")] }, async (request, reply) => {
        const q = auditQuerySchema.parse(request.query);
        const rows = await repos.auditLogs.findAll(q);
        const csv = (0, csv_1.buildCsv)(["Waktu", "Pengguna", "Aktivitas", "Entitas", "ID Data", "Hasil", "Keterangan"], rows.map((l) => [
            l.timestamp,
            l.username,
            l.action,
            l.entityName || "-",
            l.affectedId || "-",
            l.result,
            l.note || "-"
        ]));
        return reply
            .header("Content-Type", "text/csv; charset=utf-8")
            .header("Content-Disposition", `attachment; filename="log-aktivitas-${(0, time_1.getTodayIsoWib)()}.csv"`)
            .send(csv);
    });
}
//# sourceMappingURL=audit.routes.js.map