import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole } from "../middlewares/auth";
import { AttendanceService } from "../services/attendanceService";
import { AuditService } from "../services/auditService";
import { Repositories } from "../types/repositories";
import { buildCsv } from "../utils/csv";
import { getTodayIsoWib } from "../utils/time";

const filterQuerySchema = z.object({
  date: z.string().trim().optional(),
  className: z.string().trim().optional(),
  status: z.string().trim().optional(),
  search: z.string().trim().optional()
});

const checkInSchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  note: z.string().trim().max(1000).default("")
});

const correctionCreateSchema = z.object({
  attendanceId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(5, "Alasan koreksi minimal 5 karakter.").max(1000),
  proposedTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam usulan harus HH:MM").nullable().optional()
});

const correctionReviewSchema = z.object({
  status: z.enum(["disetujui", "ditolak"]),
  reviewNote: z.string().trim().max(1000).default("")
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

export function registerAttendanceRoutes(
  app: FastifyInstance,
  repos: Repositories,
  attendanceService: AttendanceService,
  auditService: AuditService
): void {
  app.get("/api/attendances", { preHandler: [requireAuth] }, async (request) => {
    const q = filterQuerySchema.parse(request.query);
    if (q.date) {
      await repos.attendances.ensureSessionsForDate(q.date);
    }
    const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
    const data = await repos.attendances.findAll({ ...q, employeeId });
    return { success: true, data };
  });

  app.post(
    "/api/attendances/check-in",
    { preHandler: [requireRole("guru")] },
    async (request, reply) => {
      const body = checkInSchema.parse(request.body);
      const saved = await attendanceService.checkIn(body.scheduleId, body.note, request.user);
      return reply.status(201).send({ success: true, data: saved });
    }
  );

  app.get("/api/attendances/export", { preHandler: [requireAuth] }, async (request, reply) => {
    const q = filterQuerySchema.parse(request.query);
    const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
    const rows = await repos.attendances.findAll({ ...q, employeeId });

    const csv = buildCsv(
      ["Tanggal", "Kelas", "Mapel", "Guru", "Jam Jadwal", "Jam Presensi", "Status", "Terlambat (mnt)", "Catatan Guru"],
      rows.map((r) => [
        r.date,
        r.className,
        r.subject,
        r.teacher,
        `${r.startTime}-${r.endTime}`,
        r.checkInTime || "-",
        r.status,
        r.lateMinutes,
        r.note || "-"
      ])
    );

    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Mengunduh laporan CSV",
      entityName: "presensi_guru",
      note: "Laporan Presensi"
    });

    return reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="laporan-presensi-${getTodayIsoWib()}.csv"`)
      .send(csv);
  });

  // --- KOREKSI PRESENSI (`koreksi_presensi`) ---
  app.get("/api/attendance-corrections", { preHandler: [requireAuth] }, async (request) => {
    const q = z.object({ status: z.enum(["menunggu", "disetujui", "ditolak"]).optional() }).parse(request.query);
    const data = await repos.corrections.findAll({
      status: q.status,
      ...(request.user.role === "guru" ? { requesterAccountId: request.user.id } : {})
    });
    return { success: true, data };
  });

  app.post(
    "/api/attendance-corrections",
    { preHandler: [requireRole("guru")] },
    async (request, reply) => {
      const body = correctionCreateSchema.parse(request.body);
      const created = await attendanceService.requestCorrection(
        body.attendanceId,
        body.reason,
        body.proposedTime ?? null,
        request.user
      );
      return reply.status(201).send({ success: true, data: created });
    }
  );

  app.post(
    "/api/attendance-corrections/:id/review",
    { preHandler: [requireRole("kepala", "operator")] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const body = correctionReviewSchema.parse(request.body);
      const updated = await attendanceService.reviewCorrection(
        id,
        body.status,
        body.reviewNote,
        request.user
      );
      return { success: true, data: updated };
    }
  );
}
