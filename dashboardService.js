"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardService = void 0;
const time_1 = require("../utils/time");
class DashboardService {
    repos;
    constructor(repos) {
        this.repos = repos;
    }
    async getPrincipalSummary() {
        const today = (0, time_1.getTodayIsoWib)();
        await this.repos.attendances.ensureSessionsForDate(today);
        const [employees, classes, subjects, attendances, materials, corrections] = await Promise.all([
            this.repos.employees.findAll(),
            this.repos.classes.findAll(),
            this.repos.subjects.findAll(),
            this.repos.attendances.findAll({ date: today }),
            this.repos.materials.findAll({ date: today }),
            this.repos.corrections.findAll({ status: "menunggu" })
        ]);
        return {
            date: today,
            stats: {
                totalEmployees: employees.length,
                totalTeachers: employees.filter((e) => e.jenisPegawai === "guru").length,
                totalClasses: classes.length,
                totalSubjects: subjects.length,
                pendingCorrections: corrections.length
            },
            attendanceSummary: {
                total: attendances.length,
                hadir: attendances.filter((a) => a.status === "Hadir").length,
                terlambat: attendances.filter((a) => a.status === "Terlambat").length,
                belumPresensi: attendances.filter((a) => a.status === "Belum presensi").length
            },
            materialSummary: {
                total: materials.length,
                tepatWaktu: materials.filter((m) => m.status === "Tepat waktu").length,
                terlambat: materials.filter((m) => m.status === "Terlambat").length,
                belumDiunggah: materials.filter((m) => m.status === "Belum diunggah").length
            },
            todaySchedules: attendances.map((a) => {
                const mat = materials.find((m) => m.sessionId === a.sessionId);
                return {
                    scheduleId: a.scheduleId,
                    sessionId: a.sessionId,
                    className: a.className,
                    subject: a.subject,
                    time: `${a.startTime}–${a.endTime}`,
                    teacher: a.teacher,
                    attendanceStatus: a.status,
                    materialStatus: mat?.status ?? "Belum diunggah"
                };
            })
        };
    }
    async getTeacherSummary(employeeId) {
        const today = (0, time_1.getTodayIsoWib)();
        await this.repos.attendances.ensureSessionsForDate(today);
        if (employeeId === null) {
            return {
                date: today,
                stats: { todaySchedules: 0, attendanceDone: 0, materialDone: 0, pending: 0, pendingCorrections: 0 },
                todaySchedules: [],
                assignedSchedules: []
            };
        }
        const [attendances, materials, schedules, corrections] = await Promise.all([
            this.repos.attendances.findAll({ date: today, employeeId }),
            this.repos.materials.findAll({ date: today, employeeId }),
            this.repos.schedules.findAll(),
            this.repos.corrections.findAll({ employeeId, status: "menunggu" })
        ]);
        const rows = attendances.map((a) => {
            const mat = materials.find((m) => m.sessionId === a.sessionId);
            return {
                scheduleId: a.scheduleId,
                sessionId: a.sessionId,
                className: a.className,
                subject: a.subject,
                time: `${a.startTime}–${a.endTime}`,
                attendanceStatus: a.status,
                materialStatus: mat?.status ?? "Belum diunggah"
            };
        });
        return {
            date: today,
            stats: {
                todaySchedules: rows.length,
                attendanceDone: rows.filter((r) => r.attendanceStatus !== "Belum presensi").length,
                materialDone: rows.filter((r) => r.materialStatus !== "Belum diunggah").length,
                pending: rows.filter((r) => r.attendanceStatus === "Belum presensi" || r.materialStatus === "Belum diunggah").length,
                pendingCorrections: corrections.length
            },
            todaySchedules: rows,
            assignedSchedules: schedules.filter((s) => s.employeeId === employeeId && s.status === "aktif")
        };
    }
    async getOperatorSummary() {
        const [employees, classes, subjects, assignments, users, schedules, corrections, auditLogs] = await Promise.all([
            this.repos.employees.findAll(),
            this.repos.classes.findAll(),
            this.repos.subjects.findAll(),
            this.repos.assignments.findAll(),
            this.repos.users.findAll(),
            this.repos.schedules.findAll(),
            this.repos.corrections.findAll({ status: "menunggu" }),
            this.repos.auditLogs.findAll()
        ]);
        return {
            stats: {
                totalEmployees: employees.length,
                totalClasses: classes.length,
                totalSubjects: subjects.length,
                totalAssignments: assignments.length,
                totalUsers: users.length,
                activeUsers: users.filter((u) => u.status === "aktif").length,
                totalSchedules: schedules.length,
                pendingCorrections: corrections.length,
                totalAuditLogs: auditLogs.length
            }
        };
    }
}
exports.DashboardService = DashboardService;
//# sourceMappingURL=dashboardService.js.map