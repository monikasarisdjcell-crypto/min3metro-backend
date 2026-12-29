import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireRole } from "../middlewares/auth";
import { Repositories } from "../types/repositories";
import { buildCsv } from "../utils/csv";
import { getTodayIsoWib } from "../utils/time";

const auditQuerySchema = z.object({
  date: z.string().trim().optional(),
  result: z.string().trim().optional(),
  search: z.string().trim().optional()
});

/**
 * Audit log bersifat read-only: sengaja TIDAK menyediakan endpoint POST/PUT/DELETE.
 */
export function registerAuditRoutes(app: FastifyInstance, repos: Repositories): void {
  app.get(
    "/api/audit-logs",
    { preHandler: [requireRole("kepala", "operator")] },
    async (request) => {
      const q = auditQuerySchema.parse(request.query);
      const data = await repos.auditLogs.findAll(q);
      return { success: true, data };
    }
  );

  app.get(
    "/api/audit-logs/export",
    { preHandler: [requireRole("kepala", "operator")] },
    async (request, reply) => {
      const q = auditQuerySchema.parse(request.query);
      const rows = await repos.auditLogs.findAll(q);
      const csv = buildCsv(
        ["Waktu", "Pengguna", "Aktivitas", "Entitas", "ID Data", "Hasil", "Keterangan"],
        rows.map((l) => [
          l.timestamp,
          l.username,
          l.action,
          l.entityName || "-",
          l.affectedId || "-",
          l.result,
          l.note || "-"
        ])
      );

      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="log-aktivitas-${getTodayIsoWib()}.csv"`)
        .send(csv);
    }
  );
}
