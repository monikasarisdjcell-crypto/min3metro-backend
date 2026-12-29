"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceService = void 0;
const errors_1 = require("../utils/errors");
const time_1 = require("../utils/time");
class AttendanceService {
    repos;
    auditService;
    constructor(repos, auditService) {
        this.repos = repos;
        this.auditService = auditService;
    }
    async checkIn(scheduleId, note, user) {
        const schedule = await this.repos.schedules.findById(scheduleId);
        if (!schedule) {
            throw errors_1.AppError.notFound("Jadwal pelajaran tidak ditemukan.");
        }
        if (schedule.status !== "aktif") {
            throw errors_1.AppError.badRequest("Jadwal ini sedang nonaktif.");
        }
        if (user.role === "guru" && schedule.employeeId !== user.pegawaiId) {
            throw errors_1.AppError.forbidden("Anda hanya dapat mencatat presensi untuk jadwal Anda sendiri.");
        }
        const today = (0, time_1.getTodayIsoWib)();
        const checkInDateTime = (0, time_1.getCurrentDateTimeSqlWib)();
        const saved = await this.repos.attendances.recordCheckIn({
            scheduleId: schedule.id,
            date: today,
            checkInDateTime,
            note: note.trim()
        });
        await this.auditService.log({
            accountId: user.id,
            username: user.username,
            action: `Mencatat presensi (${saved.status}${saved.lateMinutes > 0 ? ` ${saved.lateMinutes} mnt` : ""})`,
            entityName: "presensi_guru",
            affectedId: saved.id,
            afterJson: { sesi_id: saved.sessionId, waktu_presensi: saved.checkInDateTime, catatan_guru: saved.note },
            note: `${schedule.className} · ${schedule.subject}`
        });
        return saved;
    }
    async requestCorrection(attendanceId, reason, proposedTimeHM, user) {
        const att = await this.repos.attendances.findById(attendanceId);
        if (!att) {
            throw errors_1.AppError.notFound("Catatan presensi tidak ditemukan.");
        }
        if (user.role === "guru" && att.employeeId !== user.pegawaiId) {
            throw errors_1.AppError.forbidden("Anda hanya dapat mengajukan koreksi untuk presensi Anda sendiri.");
        }
        const proposedDateTime = proposedTimeHM ? `${att.date} ${proposedTimeHM}:00` : null;
        const created = await this.repos.corrections.create({
            attendanceId: att.id,
            requesterAccountId: user.id,
            reason: reason.trim(),
            proposedCheckInDateTime: proposedDateTime
        });
        await this.auditService.log({
            accountId: user.id,
            username: user.username,
            action: "Mengajukan koreksi presensi",
            entityName: "koreksi_presensi",
            affectedId: created.id,
            afterJson: { presensi_id: att.id, waktu_presensi_usulan: proposedDateTime, alasan_koreksi: reason.trim() },
            note: `${att.className} · ${att.subject}`
        });
        return created;
    }
    async reviewCorrection(correctionId, status, reviewNote, user) {
        const existing = await this.repos.corrections.findById(correctionId);
        if (!existing) {
            throw errors_1.AppError.notFound("Pengajuan koreksi presensi tidak ditemukan.");
        }
        const updated = await this.repos.corrections.review(correctionId, {
            status,
            reviewerAccountId: user.id,
            reviewNote: reviewNote.trim()
        });
        if (!updated) {
            throw errors_1.AppError.notFound("Pengajuan koreksi presensi tidak ditemukan.");
        }
        await this.auditService.log({
            accountId: user.id,
            username: user.username,
            action: `Meninjau koreksi presensi (${status})`,
            entityName: "koreksi_presensi",
            affectedId: updated.id,
            beforeJson: { status_koreksi: existing.status, waktu_presensi: existing.currentCheckInDateTime },
            afterJson: { status_koreksi: updated.status, waktu_presensi_usulan: updated.proposedCheckInDateTime, catatan_peninjau: updated.reviewNote },
            note: `${updated.className} · ${updated.subject}`
        });
        return updated;
    }
}
exports.AttendanceService = AttendanceService;
//# sourceMappingURL=attendanceService.js.map