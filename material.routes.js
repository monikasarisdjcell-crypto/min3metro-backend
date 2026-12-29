"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerMaterialRoutes = registerMaterialRoutes;
const fs_1 = __importDefault(require("fs"));
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const csv_1 = require("../utils/csv");
const errors_1 = require("../utils/errors");
const time_1 = require("../utils/time");
const upload_1 = require("../utils/upload");
const filterQuerySchema = zod_1.z.object({
    date: zod_1.z.string().trim().optional(),
    className: zod_1.z.string().trim().optional(),
    status: zod_1.z.string().trim().optional(),
    search: zod_1.z.string().trim().optional()
});
const idParamSchema = zod_1.z.object({
    id: zod_1.z.coerce.number().int().positive()
});
function registerMaterialRoutes(app, repos, materialService, auditService) {
    app.get("/api/materials", { preHandler: [auth_1.requireAuth] }, async (request) => {
        const q = filterQuerySchema.parse(request.query);
        if (q.date) {
            await repos.materials.ensureSessionsForDate(q.date);
        }
        const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
        const data = await repos.materials.findAll({ ...q, employeeId });
        return { success: true, data };
    });
    app.post("/api/materials", { preHandler: [(0, auth_1.requireRole)("guru")] }, async (request, reply) => {
        if (!request.isMultipart()) {
            throw errors_1.AppError.badRequest("Request harus menggunakan multipart/form-data.");
        }
        const fields = {};
        let uploadedFile;
        for await (const part of request.parts()) {
            if (part.type === "file") {
                const buffer = await part.toBuffer();
                if (part.filename && buffer.length > 0) {
                    uploadedFile = {
                        fileName: part.filename,
                        buffer
                    };
                }
            }
            else {
                fields[part.fieldname] = String(part.value ?? "");
            }
        }
        const parsed = zod_1.z
            .object({
            scheduleId: zod_1.z.coerce.number().int().positive("Jadwal wajib dipilih."),
            summary: zod_1.z.string().trim().max(10000).default(""),
            changeNote: zod_1.z.string().trim().max(500).default("")
        })
            .parse(fields);
        const saved = await materialService.submit({
            scheduleId: parsed.scheduleId,
            summary: parsed.summary,
            changeNote: parsed.changeNote,
            file: uploadedFile
        }, request.user);
        return reply.status(201).send({ success: true, data: saved });
    });
    app.get("/api/materials/:id/revisions", { preHandler: [auth_1.requireAuth] }, async (request) => {
        const { id } = idParamSchema.parse(request.params);
        const material = await repos.materials.findById(id);
        if (!material)
            throw errors_1.AppError.notFound("Materi tidak ditemukan.");
        if (request.user.role === "guru" && material.employeeId !== request.user.pegawaiId) {
            throw errors_1.AppError.forbidden("Anda tidak dapat melihat riwayat materi milik guru lain.");
        }
        const data = await repos.materials.findRevisions(id);
        return { success: true, data };
    });
    app.get("/api/materials/:id/download", { preHandler: [auth_1.requireAuth] }, async (request, reply) => {
        const { id } = idParamSchema.parse(request.params);
        const material = await repos.materials.findById(id);
        if (!material)
            throw errors_1.AppError.notFound("Materi tidak ditemukan.");
        if (request.user.role === "guru" && material.employeeId !== request.user.pegawaiId) {
            throw errors_1.AppError.forbidden("Anda tidak dapat mengunduh berkas milik guru lain.");
        }
        if (!material.storedFileName) {
            throw errors_1.AppError.notFound("Berkas fisik tidak tersedia untuk data contoh ini.");
        }
        const filePath = (0, upload_1.resolveSafeUploadPath)(material.storedFileName);
        if (!fs_1.default.existsSync(filePath)) {
            throw errors_1.AppError.notFound("Berkas tidak ditemukan di penyimpanan server.");
        }
        return reply
            .header("Content-Type", material.mimeType || "application/octet-stream")
            .header("Content-Disposition", `attachment; filename="${material.fileName.replace(/"/g, "")}"`)
            .send(fs_1.default.createReadStream(filePath));
    });
    app.get("/api/materials/export", { preHandler: [auth_1.requireAuth] }, async (request, reply) => {
        const q = filterQuerySchema.parse(request.query);
        const employeeId = request.user.role === "guru" ? (request.user.pegawaiId ?? -1) : undefined;
        const rows = await repos.materials.findAll({ ...q, employeeId });
        const csv = (0, csv_1.buildCsv)(["Tanggal", "Kelas", "Mapel", "Guru", "Isi Materi", "Berkas", "Waktu Unggah", "Batas", "Status", "Revisi"], rows.map((r) => [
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
        ]));
        await auditService.log({
            accountId: request.user.id,
            username: request.user.username,
            action: "Mengunduh laporan CSV",
            entityName: "materi_pembelajaran",
            note: "Laporan Materi"
        });
        return reply
            .header("Content-Type", "text/csv; charset=utf-8")
            .header("Content-Disposition", `attachment; filename="laporan-materi-${(0, time_1.getTodayIsoWib)()}.csv"`)
            .send(csv);
    });
}
//# sourceMappingURL=material.routes.js.map