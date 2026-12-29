"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaterialService = void 0;
const errors_1 = require("../utils/errors");
const time_1 = require("../utils/time");
const upload_1 = require("../utils/upload");
class MaterialService {
    repos;
    auditService;
    constructor(repos, auditService) {
        this.repos = repos;
        this.auditService = auditService;
    }
    async submit(input, user) {
        const schedule = await this.repos.schedules.findById(input.scheduleId);
        if (!schedule) {
            throw errors_1.AppError.notFound("Jadwal pelajaran tidak ditemukan.");
        }
        if (schedule.status !== "aktif") {
            throw errors_1.AppError.badRequest("Jadwal ini sedang nonaktif.");
        }
        if (user.role === "guru" && schedule.employeeId !== user.pegawaiId) {
            throw errors_1.AppError.forbidden("Anda hanya dapat mengunggah materi untuk jadwal Anda sendiri.");
        }
        if (!input.summary.trim() && !input.file) {
            throw errors_1.AppError.badRequest("Isi ringkasan materi atau unggah berkas terlebih dahulu.");
        }
        const today = (0, time_1.getTodayIsoWib)();
        const existing = await this.repos.materials.findByScheduleAndDate(schedule.id, today);
        let fileName = existing?.fileName ?? "";
        let storedFileName = existing?.storedFileName ?? "";
        let filePath = existing?.filePath ?? "";
        let mimeType = existing?.mimeType ?? "";
        let fileSize = existing?.fileSize ?? 0;
        if (input.file) {
            const savedFile = await (0, upload_1.saveUploadedBuffer)(input.file.fileName, input.file.buffer);
            fileName = savedFile.originalName;
            storedFileName = savedFile.storedFileName;
            filePath = `uploads/${savedFile.storedFileName}`;
            mimeType = savedFile.mimeType;
            fileSize = savedFile.size;
        }
        const submittedDateTime = (0, time_1.getCurrentDateTimeSqlWib)();
        const finalSummary = input.summary.trim() || (fileName ? `Ringkasan terlampir pada berkas: ${fileName}` : "");
        const saved = await this.repos.materials.upsert({
            scheduleId: schedule.id,
            date: today,
            uploadedByAccountId: user.id,
            summary: finalSummary,
            fileName,
            storedFileName,
            filePath,
            mimeType,
            fileSize,
            submittedDateTime,
            changeNote: (input.changeNote ?? "").trim()
        });
        await this.auditService.log({
            accountId: user.id,
            username: user.username,
            action: existing && existing.id > 0 ? `Memperbarui materi (${saved.status})` : `Mengirim materi (${saved.status})`,
            entityName: "materi_pembelajaran",
            affectedId: saved.id,
            beforeJson: existing && existing.id > 0 ? { isi_materi: existing.summary, nama_file_asli: existing.fileName } : null,
            afterJson: { isi_materi: saved.summary, nama_file_asli: saved.fileName, waktu_pengumpulan: saved.submittedDateTime },
            note: `${schedule.className} · ${schedule.subject}${fileName ? ` · ${fileName}` : ""}`
        });
        return saved;
    }
}
exports.MaterialService = MaterialService;
//# sourceMappingURL=materialService.js.map