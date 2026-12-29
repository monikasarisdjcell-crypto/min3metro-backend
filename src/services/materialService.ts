import { JwtUserPayload, Material } from "../types/domain";
import { Repositories } from "../types/repositories";
import { AppError } from "../utils/errors";
import { getCurrentDateTimeSqlWib, getTodayIsoWib } from "../utils/time";
import { saveUploadedBuffer } from "../utils/upload";
import { AuditService } from "./auditService";

export interface SubmitMaterialInput {
  scheduleId: number;
  summary: string;
  changeNote?: string;
  file?: {
    fileName: string;
    buffer: Buffer;
  };
}

export class MaterialService {
  constructor(
    private readonly repos: Repositories,
    private readonly auditService: AuditService
  ) {}

  async submit(input: SubmitMaterialInput, user: JwtUserPayload): Promise<Material> {
    const schedule = await this.repos.schedules.findById(input.scheduleId);
    if (!schedule) {
      throw AppError.notFound("Jadwal pelajaran tidak ditemukan.");
    }
    if (schedule.status !== "aktif") {
      throw AppError.badRequest("Jadwal ini sedang nonaktif.");
    }

    if (user.role === "guru" && schedule.employeeId !== user.pegawaiId) {
      throw AppError.forbidden("Anda hanya dapat mengunggah materi untuk jadwal Anda sendiri.");
    }

    if (!input.summary.trim() && !input.file) {
      throw AppError.badRequest(
        "Isi ringkasan materi atau unggah berkas terlebih dahulu."
      );
    }

    const today = getTodayIsoWib();
    const existing = await this.repos.materials.findByScheduleAndDate(schedule.id, today);

    let fileName = existing?.fileName ?? "";
    let storedFileName = existing?.storedFileName ?? "";
    let filePath = existing?.filePath ?? "";
    let mimeType = existing?.mimeType ?? "";
    let fileSize = existing?.fileSize ?? 0;

    if (input.file) {
      const savedFile = await saveUploadedBuffer(input.file.fileName, input.file.buffer);
      fileName = savedFile.originalName;
      storedFileName = savedFile.storedFileName;
      filePath = `uploads/${savedFile.storedFileName}`;
      mimeType = savedFile.mimeType;
      fileSize = savedFile.size;
    }

    const submittedDateTime = getCurrentDateTimeSqlWib();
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
