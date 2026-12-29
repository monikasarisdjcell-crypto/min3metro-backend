import fs from "fs";
import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole } from "../middlewares/auth";
import { AuditService } from "../services/auditService";
import { MaterialService } from "../services/materialService";
import { Repositories } from "../types/repositories";
import { buildCsv } from "../utils/csv";
import { AppError } from "../utils/errors";
import { getTodayIsoWib } from "../utils/time";
import { resolveSafeUploadPath } from "../utils/upload";

const filterQuerySchema = z.object({
  date: z.string().trim().optional(),
  className: z.string().trim().optional(),
  status: z.string().trim().optional(),
  search: z.string().trim().optional()
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

export function registerMaterialRoutes(
  app: FastifyInstance,
  repos: Repositories,
  materialService: MaterialService,
  auditService: AuditService
): void {
  app.get("/api/materials", { preHandler: [requireAuth] }, async (request) => {
    const q = filterQuerySchema.parse(request.query);
    if (q.date) {
      await repos.materials.ensureSessionsForDate(q.date);
    }
    const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
    const data = await repos.materials.findAll({ ...q, employeeId });
    return { success: true, data };
  });

  app.post(
    "/api/materials",
    { preHandler: [requireRole("guru")] },
    async (request, reply) => {
      if (!request.isMultipart()) {
        throw AppError.badRequest("Request harus menggunakan multipart/form-data.");
      }

      const fields: Record<string, string> = {};
      let uploadedFile: { fileName: string; buffer: Buffer } | undefined;

      for await (const part of request.parts()) {
        if (part.type === "file") {
          const buffer = await part.toBuffer();
          if (part.filename && buffer.length > 0) {
            uploadedFile = {
              fileName: part.filename,
              buffer
            };
          }
        } else {
          fields[part.fieldname] = String(part.value ?? "");
        }
      }

      const parsed = z
        .object({
          scheduleId: z.coerce.number().int().positive("Jadwal wajib dipilih."),
          summary: z.string().trim().max(10000).default(""),
          changeNote: z.string().trim().max(500).default("")
        })
        .parse(fields);

      const saved = await materialService.submit(
        {
          scheduleId: parsed.scheduleId,
          summary: parsed.summary,
          changeNote: parsed.changeNote,
          file: uploadedFile
        },
        request.user
      );

      return reply.status(201).send({ success: true, data: saved });
    }
  );

  app.get(
    "/api/materials/:id/revisions",
    { preHandler: [requireAuth] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const material = await repos.materials.findById(id);
      if (!material) throw AppError.notFound("Materi tidak ditemukan.");
      if (request.user.role === "guru" && material.employeeId !== request.user.pegawaiId) {
        throw AppError.forbidden("Anda tidak dapat melihat riwayat materi milik guru lain.");
      }
      const data = await repos.materials.findRevisions(id);
      return { success: true, data };
    }
  );

  app.get(
    "/api/materials/:id/download",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const material = await repos.materials.findById(id);
      if (!material) throw AppError.notFound("Materi tidak ditemukan.");

      if (request.user.role === "guru" && material.employeeId !== request.user.pegawaiId) {
        throw AppError.forbidden("Anda tidak dapat mengunduh berkas milik guru lain.");
      }

      if (!material.storedFileName) {
        throw AppError.notFound("Berkas fisik tidak tersedia untuk data contoh ini.");
      }

      const filePath = resolveSafeUploadPath(material.storedFileName);
      if (!fs.existsSync(filePath)) {
        throw AppError.notFound("Berkas tidak ditemukan di penyimpanan server.");
      }

      return reply
        .header("Content-Type", material.mimeType || "application/octet-stream")
        .header(
          "Content-Disposition",
          `attachment; filename="${material.fileName.replace(/"/g, "")}"`
        )
        .send(fs.createReadStream(filePath));
    }
  );

  app.get("/api/materials/export", { preHandler: [requireAuth] }, async (request, reply) => {
    const q = filterQuerySchema.parse(request.query);
    const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
    const rows = await repos.materials.findAll({ ...q, employeeId });

    const csv = buildCsv(
      ["Tanggal", "Kelas", "Mapel", "Guru", "Isi Materi", "Berkas", "Waktu Unggah", "Batas", "Status", "Revisi"],
      rows.map((r) => [
        r.date,
        r.className,
        r.subject,
        r.teacher,
        r.summary || "-",
        r.fileName || "-",
        r.submittedAt || "-",
        r.deadlineAt,
        r.status,
        r.revisionCount
      ])
    );

    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Mengunduh laporan CSV",
      entityName: "materi_pembelajaran",
      note: "Laporan Materi"
    });

    return reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="laporan-materi-${getTodayIsoWib()}.csv"`)
      .send(csv);
  });
}
