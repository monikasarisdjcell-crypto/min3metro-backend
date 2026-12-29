"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMockRepositories = createMockRepositories;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const env_1 = require("../../config/env");
const domain_1 = require("../../types/domain");
const errors_1 = require("../../utils/errors");
const time_1 = require("../../utils/time");
const seed_1 = require("./seed");
function loadSnapshot(filePath, persist) {
    if (persist && fs_1.default.existsSync(filePath)) {
        try {
            const raw = fs_1.default.readFileSync(filePath, "utf8");
            const parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.sessions) && Array.isArray(parsed.corrections)) {
                return parsed;
            }
        }
        catch {
            // Jatuh kembali ke seed jika snapshot versi lama tidak kompatibel
        }
    }
    const seeded = (0, seed_1.createSeedData)();
    if (persist) {
        saveSnapshot(filePath, seeded);
    }
    return seeded;
}
function saveSnapshot(filePath, snapshot) {
    fs_1.default.mkdirSync(path_1.default.dirname(filePath), { recursive: true });
    fs_1.default.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), "utf8");
}
function createMockRepositories(options) {
    const persist = options?.persist ?? env_1.env.NODE_ENV !== "test";
    const filePath = options?.filePath ?? env_1.env.mockDbFileAbsolute;
    const db = loadSnapshot(filePath, persist);
    const flush = () => {
        if (persist)
            saveSnapshot(filePath, db);
    };
    const nextId = () => {
        db.nextId += 1;
        return db.nextId;
    };
    const mapUser = (u) => {
        const emp = u.pegawaiId ? db.employees.find((e) => e.id === u.pegawaiId) : undefined;
        return {
            id: u.id,
            pegawaiId: u.pegawaiId,
            pegawaiName: emp ? emp.name : null,
            username: u.username,
            passwordHash: u.passwordHash,
            name: emp ? emp.name : u.username,
            role: u.role,
            roleName: domain_1.ROLE_DISPLAY_NAMES[u.role],
            status: u.status,
            loginTerakhir: u.loginTerakhir,
            createdAt: u.createdAt
        };
    };
    const mapSchedule = (s) => {
        const emp = db.employees.find((e) => e.id === s.employeeId);
        const subj = db.subjects.find((m) => m.id === s.subjectId);
        const cls = db.classes.find((k) => k.id === s.classId);
        const acc = db.users.find((u) => u.pegawaiId === s.employeeId);
        return {
            id: s.id,
            employeeId: s.employeeId,
            subjectId: s.subjectId,
            classId: s.classId,
            day: s.day,
            startTime: (0, time_1.toHM)(s.startTime),
            endTime: (0, time_1.toHM)(s.endTime),
            status: s.status,
            teacher: emp?.name ?? "—",
            teacherUsername: acc?.username ?? null,
            subject: subj?.name ?? "—",
            className: cls?.name ?? "—"
        };
    };
    const ensureAssignment = (employeeId, subjectId) => {
        const exists = db.assignments.some((a) => a.employeeId === employeeId && a.subjectId === subjectId);
        if (!exists) {
            const emp = db.employees.find((e) => e.id === employeeId);
            const subj = db.subjects.find((s) => s.id === subjectId);
            db.assignments.unshift({
                employeeId,
                employeeName: emp?.name ?? "—",
                subjectId,
                subjectName: subj?.name ?? "—",
                assignedDate: (0, time_1.getTodayIsoWib)()
            });
        }
    };
    const ensureSessionsForDate = async (date) => {
        const dayName = (0, time_1.getDayNameFromIsoDate)(date);
        let changed = false;
        for (const s of db.schedules) {
            if (s.status !== "aktif" || s.day !== dayName)
                continue;
            const exists = db.sessions.some((sess) => sess.scheduleId === s.id && sess.date === date);
            if (!exists) {
                db.sessions.unshift({
                    id: nextId(),
                    scheduleId: s.id,
                    date,
                    employeeId: s.employeeId,
                    subjectId: s.subjectId,
                    classId: s.classId,
                    startTime: (0, time_1.toHM)(s.startTime),
                    endTime: (0, time_1.toHM)(s.endTime),
                    status: "terjadwal"
                });
                changed = true;
            }
        }
        if (changed)
            flush();
    };
    const ensureSessionForScheduleDate = (scheduleId, date) => {
        const existing = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
        if (existing)
            return existing;
        const sched = db.schedules.find((s) => s.id === scheduleId);
        if (!sched)
            throw errors_1.AppError.notFound("Jadwal pelajaran tidak ditemukan.");
        const created = {
            id: nextId(),
            scheduleId: sched.id,
            date,
            employeeId: sched.employeeId,
            subjectId: sched.subjectId,
            classId: sched.classId,
            startTime: (0, time_1.toHM)(sched.startTime),
            endTime: (0, time_1.toHM)(sched.endTime),
            status: "terjadwal"
        };
        db.sessions.unshift(created);
        flush();
        return created;
    };
    const mapAttendanceFromSession = (sess) => {
        const emp = db.employees.find((e) => e.id === sess.employeeId);
        const subj = db.subjects.find((m) => m.id === sess.subjectId);
        const cls = db.classes.find((k) => k.id === sess.classId);
        const acc = db.users.find((u) => u.pegawaiId === sess.employeeId);
        const rec = db.attendances.find((a) => a.sessionId === sess.id);
        const metrics = (0, time_1.computeAttendanceMetrics)(rec?.checkInDateTime ?? null, (0, time_1.toHM)(sess.startTime));
        return {
            id: rec?.id ?? 0,
            sessionId: sess.id,
            scheduleId: sess.scheduleId,
            date: sess.date,
            classId: sess.classId,
            className: cls?.name ?? "—",
            subjectId: sess.subjectId,
            subject: subj?.name ?? "—",
            employeeId: sess.employeeId,
            teacher: emp?.name ?? "—",
            teacherUsername: acc?.username ?? null,
            startTime: (0, time_1.toHM)(sess.startTime),
            endTime: (0, time_1.toHM)(sess.endTime),
            checkInTime: metrics.checkInTime,
            checkInDateTime: rec?.checkInDateTime ?? null,
            metodePresensi: rec?.metodePresensi ?? "mandiri",
            note: rec?.note ?? "",
            status: metrics.status,
            lateMinutes: metrics.lateMinutes
        };
    };
    const mapMaterialFromSession = (sess) => {
        const emp = db.employees.find((e) => e.id === sess.employeeId);
        const subj = db.subjects.find((m) => m.id === sess.subjectId);
        const cls = db.classes.find((k) => k.id === sess.classId);
        const acc = db.users.find((u) => u.pegawaiId === sess.employeeId);
        const rec = db.materials.find((m) => m.sessionId === sess.id);
        const metrics = (0, time_1.computeMaterialMetrics)(rec?.submittedDateTime ?? null, (0, time_1.toHM)(sess.endTime), env_1.env.MATERIAL_GRACE_MINUTES);
        const revisionCount = rec ? db.materialRevisions.filter((r) => r.materialId === rec.id).length : 0;
        return {
            id: rec?.id ?? 0,
            sessionId: sess.id,
            scheduleId: sess.scheduleId,
            uploadedByAccountId: rec?.uploadedByAccountId ?? null,
            date: sess.date,
            classId: sess.classId,
            className: cls?.name ?? "—",
            subjectId: sess.subjectId,
            subject: subj?.name ?? "—",
            employeeId: sess.employeeId,
            teacher: emp?.name ?? "—",
            teacherUsername: acc?.username ?? null,
            summary: rec?.summary ?? "",
            fileName: rec?.fileName ?? "",
            storedFileName: rec?.storedFileName ?? "",
            filePath: rec?.filePath ?? "",
            mimeType: rec?.mimeType ?? "",
            fileSize: rec?.fileSize ?? 0,
            submittedAt: metrics.submittedAt,
            submittedDateTime: rec?.submittedDateTime ?? null,
            deadlineAt: metrics.deadlineAt,
            status: metrics.status,
            revisionCount
        };
    };
    const mapCorrection = (c) => {
        const att = db.attendances.find((a) => a.id === c.attendanceId);
        const sess = att ? db.sessions.find((s) => s.id === att.sessionId) : undefined;
        const emp = sess ? db.employees.find((e) => e.id === sess.employeeId) : undefined;
        const subj = sess ? db.subjects.find((m) => m.id === sess.subjectId) : undefined;
        const cls = sess ? db.classes.find((k) => k.id === sess.classId) : undefined;
        const reqUser = db.users.find((u) => u.id === c.requesterAccountId);
        const revUser = c.reviewerAccountId ? db.users.find((u) => u.id === c.reviewerAccountId) : undefined;
        return {
            id: c.id,
            attendanceId: c.attendanceId,
            sessionId: sess?.id ?? 0,
            scheduleId: sess?.scheduleId ?? 0,
            date: sess?.date ?? "",
            className: cls?.name ?? "—",
            subject: subj?.name ?? "—",
            teacher: emp?.name ?? "—",
            employeeId: sess?.employeeId ?? 0,
            requesterAccountId: c.requesterAccountId,
            requesterUsername: reqUser?.username ?? "—",
            reason: c.reason,
            currentCheckInDateTime: att?.checkInDateTime ?? "",
            proposedCheckInDateTime: c.proposedCheckInDateTime,
            status: c.status,
            reviewerAccountId: c.reviewerAccountId,
            reviewerUsername: revUser?.username ?? null,
            reviewNote: c.reviewNote,
            requestedAt: c.requestedAt,
            reviewedAt: c.reviewedAt
        };
    };
    function makeSimpleCrudRepo(getList, setList, checkDeleteRef) {
        return {
            async findAll() {
                return getList().map((item) => ({ ...item }));
            },
            async findById(id) {
                const found = getList().find((item) => item.id === id);
                return found ? { ...found } : null;
            },
            async create(data) {
                const created = { id: nextId(), ...data };
                setList([created, ...getList()]);
                flush();
                return { ...created };
            },
            async update(id, data) {
                const list = getList();
                const index = list.findIndex((item) => item.id === id);
                if (index === -1)
                    return null;
                const updated = { ...list[index], ...data, id };
                list[index] = updated;
                flush();
                return { ...updated };
            },
            async delete(id) {
                if (checkDeleteRef)
                    checkDeleteRef(id);
                const list = getList();
                const next = list.filter((item) => item.id !== id);
                if (next.length === list.length)
                    return false;
                setList(next);
                flush();
                return true;
            }
        };
    }
    return {
        driver: "mock",
        employees: makeSimpleCrudRepo(() => db.employees, (items) => { db.employees = items; }, (id) => {
            const usedIn = db.users.some((u) => u.pegawaiId === id) ||
                db.schedules.some((s) => s.employeeId === id) ||
                db.assignments.some((a) => a.employeeId === id) ||
                db.sessions.some((s) => s.employeeId === id);
            if (usedIn) {
                throw errors_1.AppError.conflict("Pegawai masih terkait dengan akun, penugasan, jadwal, atau sesi pelajaran.");
            }
        }),
        users: {
            async findAll() {
                return db.users.map(mapUser);
            },
            async findById(id) {
                const found = db.users.find((u) => u.id === id);
                return found ? mapUser(found) : null;
            },
            async findByUsername(username) {
                const found = db.users.find((u) => u.username === username);
                return found ? mapUser(found) : null;
            },
            async findByPegawaiId(pegawaiId) {
                const found = db.users.find((u) => u.pegawaiId === pegawaiId);
                return found ? mapUser(found) : null;
            },
            async create(data) {
                if (data.pegawaiId !== null) {
                    if (!db.employees.some((e) => e.id === data.pegawaiId)) {
                        throw errors_1.AppError.badRequest("Pegawai terkait tidak ditemukan.");
                    }
                    if (db.users.some((u) => u.pegawaiId === data.pegawaiId)) {
                        throw errors_1.AppError.conflict("Pegawai tersebut sudah memiliki akun pengguna.");
                    }
                }
                const created = {
                    id: nextId(),
                    pegawaiId: data.pegawaiId,
                    username: data.username,
                    passwordHash: data.passwordHash,
                    role: data.role,
                    status: data.status,
                    loginTerakhir: null,
                    createdAt: (0, time_1.getCurrentDateTimeSqlWib)()
                };
                db.users.unshift(created);
                flush();
                return mapUser(created);
            },
            async update(id, data) {
                const idx = db.users.findIndex((u) => u.id === id);
                if (idx === -1)
                    return null;
                const current = db.users[idx];
                if (data.pegawaiId !== undefined && data.pegawaiId !== null) {
                    if (!db.employees.some((e) => e.id === data.pegawaiId)) {
                        throw errors_1.AppError.badRequest("Pegawai terkait tidak ditemukan.");
                    }
                    if (db.users.some((u) => u.pegawaiId === data.pegawaiId && u.id !== id)) {
                        throw errors_1.AppError.conflict("Pegawai tersebut sudah terhubung dengan akun lain.");
                    }
                }
                const updated = {
                    ...current,
                    ...(data.pegawaiId !== undefined ? { pegawaiId: data.pegawaiId } : {}),
                    ...(data.username !== undefined ? { username: data.username } : {}),
                    ...(data.passwordHash !== undefined ? { passwordHash: data.passwordHash } : {}),
                    ...(data.role !== undefined ? { role: data.role } : {}),
                    ...(data.status !== undefined ? { status: data.status } : {})
                };
                db.users[idx] = updated;
                flush();
                return mapUser(updated);
            },
            async delete(id) {
                const usedIn = db.materials.some((m) => m.uploadedByAccountId === id) ||
                    db.materialRevisions.some((r) => r.changedByAccountId === id) ||
                    db.corrections.some((c) => c.requesterAccountId === id || c.reviewerAccountId === id);
                if (usedIn) {
                    throw errors_1.AppError.conflict("Akun masih memiliki riwayat materi atau koreksi presensi. Ubah status menjadi nonaktif.");
                }
                const next = db.users.filter((u) => u.id !== id);
                if (next.length === db.users.length)
                    return false;
                db.users = next;
                flush();
                return true;
            },
            async touchLastLogin(id) {
                const found = db.users.find((u) => u.id === id);
                if (found) {
                    found.loginTerakhir = (0, time_1.getCurrentDateTimeSqlWib)();
                    flush();
                }
            }
        },
        classes: makeSimpleCrudRepo(() => db.classes, (items) => { db.classes = items; }, (id) => {
            if (db.schedules.some((s) => s.classId === id) || db.sessions.some((s) => s.classId === id)) {
                throw errors_1.AppError.conflict("Kelas masih digunakan oleh jadwal atau sesi pelajaran.");
            }
        }),
        subjects: makeSimpleCrudRepo(() => db.subjects, (items) => { db.subjects = items; }, (id) => {
            if (db.assignments.some((a) => a.subjectId === id) ||
                db.schedules.some((s) => s.subjectId === id) ||
                db.sessions.some((s) => s.subjectId === id)) {
                throw errors_1.AppError.conflict("Mata pelajaran masih digunakan oleh penugasan guru, jadwal, atau sesi pelajaran.");
            }
        }),
        assignments: {
            async findAll() {
                return db.assignments.map((a) => {
                    const emp = db.employees.find((e) => e.id === a.employeeId);
                    const subj = db.subjects.find((s) => s.id === a.subjectId);
                    return {
                        employeeId: a.employeeId,
                        employeeName: emp?.name ?? a.employeeName,
                        subjectId: a.subjectId,
                        subjectName: subj?.name ?? a.subjectName,
                        assignedDate: a.assignedDate
                    };
                });
            },
            async assign(employeeId, subjectId, assignedDate = null) {
                const emp = db.employees.find((e) => e.id === employeeId);
                const subj = db.subjects.find((s) => s.id === subjectId);
                if (!emp || !subj)
                    throw errors_1.AppError.badRequest("Pegawai atau mata pelajaran tidak ditemukan.");
                const existing = db.assignments.find((a) => a.employeeId === employeeId && a.subjectId === subjectId);
                if (existing)
                    return { ...existing, employeeName: emp.name, subjectName: subj.name };
                const created = {
                    employeeId,
                    employeeName: emp.name,
                    subjectId,
                    subjectName: subj.name,
                    assignedDate: assignedDate ?? (0, time_1.getTodayIsoWib)()
                };
                db.assignments.unshift(created);
                flush();
                return { ...created };
            },
            async remove(employeeId, subjectId) {
                const usedInSchedule = db.schedules.some((s) => s.employeeId === employeeId && s.subjectId === subjectId);
                if (usedInSchedule) {
                    throw errors_1.AppError.conflict("Penugasan tidak dapat dihapus karena masih dipakai oleh jadwal pelajaran.");
                }
                const next = db.assignments.filter((a) => !(a.employeeId === employeeId && a.subjectId === subjectId));
                if (next.length === db.assignments.length)
                    return false;
                db.assignments = next;
                flush();
                return true;
            }
        },
        schedules: {
            async findAll() {
                return db.schedules.map(mapSchedule);
            },
            async findById(id) {
                const found = db.schedules.find((s) => s.id === id);
                return found ? mapSchedule(found) : null;
            },
            async create(data) {
                if (!db.employees.some((e) => e.id === data.employeeId))
                    throw errors_1.AppError.badRequest("Guru tidak ditemukan.");
                if (!db.subjects.some((s) => s.id === data.subjectId))
                    throw errors_1.AppError.badRequest("Mata pelajaran tidak ditemukan.");
                if (!db.classes.some((c) => c.id === data.classId))
                    throw errors_1.AppError.badRequest("Kelas tidak ditemukan.");
                ensureAssignment(data.employeeId, data.subjectId);
                const created = {
                    id: nextId(),
                    employeeId: data.employeeId,
                    subjectId: data.subjectId,
                    classId: data.classId,
                    day: data.day,
                    startTime: (0, time_1.toHM)(data.startTime),
                    endTime: (0, time_1.toHM)(data.endTime),
                    status: data.status
                };
                db.schedules.unshift(created);
                flush();
                return mapSchedule(created);
            },
            async update(id, data) {
                const idx = db.schedules.findIndex((s) => s.id === id);
                if (idx === -1)
                    return null;
                const merged = {
                    ...db.schedules[idx],
                    ...data,
                    startTime: data.startTime ? (0, time_1.toHM)(data.startTime) : db.schedules[idx].startTime,
                    endTime: data.endTime ? (0, time_1.toHM)(data.endTime) : db.schedules[idx].endTime,
                    id
                };
                ensureAssignment(merged.employeeId, merged.subjectId);
                db.schedules[idx] = merged;
                flush();
                return mapSchedule(merged);
            },
            async delete(id) {
                if (db.sessions.some((s) => s.scheduleId === id)) {
                    throw errors_1.AppError.conflict("Jadwal sudah memiliki riwayat sesi pelajaran. Nonaktifkan status jadwal sebagai gantinya.");
                }
                const next = db.schedules.filter((s) => s.id !== id);
                if (next.length === db.schedules.length)
                    return false;
                db.schedules = next;
                flush();
                return true;
            }
        },
        attendances: {
            ensureSessionsForDate,
            async findSessionByScheduleAndDate(scheduleId, date) {
                const found = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
                return found ? { ...found } : null;
            },
            async findAll(filter) {
                const q = filter?.search?.trim().toLowerCase() ?? "";
                return db.sessions
                    .map(mapAttendanceFromSession)
                    .filter((row) => {
                    if (filter?.employeeId !== undefined && row.employeeId !== filter.employeeId)
                        return false;
                    if (filter?.date && row.date !== filter.date)
                        return false;
                    if (filter?.className && row.className !== filter.className)
                        return false;
                    if (filter?.status && row.status !== filter.status)
                        return false;
                    if (q) {
                        const hay = `${row.teacher} ${row.subject} ${row.className} ${row.note}`.toLowerCase();
                        if (!hay.includes(q))
                            return false;
                    }
                    return true;
                })
                    .sort((a, b) => (b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime)));
            },
            async findById(id) {
                const rec = db.attendances.find((a) => a.id === id);
                if (!rec)
                    return null;
                const sess = db.sessions.find((s) => s.id === rec.sessionId);
                return sess ? mapAttendanceFromSession(sess) : null;
            },
            async findByScheduleAndDate(scheduleId, date) {
                const sess = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
                return sess ? mapAttendanceFromSession(sess) : null;
            },
            async recordCheckIn(input) {
                const sess = ensureSessionForScheduleDate(input.scheduleId, input.date);
                const existing = db.attendances.find((a) => a.sessionId === sess.id);
                if (existing) {
                    throw errors_1.AppError.conflict(`Presensi sesi ini sudah tercatat pada pukul ${(0, time_1.toHM)(existing.checkInDateTime)} WIB.`);
                }
                db.attendances.unshift({
                    id: nextId(),
                    sessionId: sess.id,
                    checkInDateTime: input.checkInDateTime,
                    metodePresensi: "mandiri",
                    note: input.note
                });
                sess.status = "berlangsung";
                flush();
                return mapAttendanceFromSession(sess);
            }
        },
        materials: {
            ensureSessionsForDate,
            async findAll(filter) {
                const q = filter?.search?.trim().toLowerCase() ?? "";
                return db.sessions
                    .map(mapMaterialFromSession)
                    .filter((row) => {
                    if (filter?.employeeId !== undefined && row.employeeId !== filter.employeeId)
                        return false;
                    if (filter?.date && row.date !== filter.date)
                        return false;
                    if (filter?.className && row.className !== filter.className)
                        return false;
                    if (filter?.status && row.status !== filter.status)
                        return false;
                    if (q) {
                        const hay = `${row.teacher} ${row.subject} ${row.summary} ${row.fileName} ${row.className}`.toLowerCase();
                        if (!hay.includes(q))
                            return false;
                    }
                    return true;
                })
                    .sort((a, b) => (b.date.localeCompare(a.date) || a.deadlineAt.localeCompare(b.deadlineAt)));
            },
            async findById(id) {
                const rec = db.materials.find((m) => m.id === id);
                if (!rec)
                    return null;
                const sess = db.sessions.find((s) => s.id === rec.sessionId);
                return sess ? mapMaterialFromSession(sess) : null;
            },
            async findByScheduleAndDate(scheduleId, date) {
                const sess = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
                return sess ? mapMaterialFromSession(sess) : null;
            },
            async findRevisions(materialId) {
                return db.materialRevisions
                    .filter((r) => r.materialId === materialId)
                    .sort((a, b) => b.id - a.id)
                    .map((r) => {
                    const u = db.users.find((acc) => acc.id === r.changedByAccountId);
                    return {
                        id: r.id,
                        materialId: r.materialId,
                        changedByAccountId: r.changedByAccountId,
                        changedByUsername: u?.username ?? "—",
                        previousSummary: r.previousSummary,
                        previousFileName: r.previousFileName,
                        previousFilePath: r.previousFilePath,
                        changedAt: r.changedAt,
                        changeNote: r.changeNote
                    };
                });
            },
            async upsert(input) {
                const sess = ensureSessionForScheduleDate(input.scheduleId, input.date);
                const existing = db.materials.find((m) => m.sessionId === sess.id);
                if (existing) {
                    // Simpan versi lama ke riwayat_materi secara otomatis
                    db.materialRevisions.unshift({
                        id: nextId(),
                        materialId: existing.id,
                        changedByAccountId: input.uploadedByAccountId,
                        previousSummary: existing.summary,
                        previousFileName: existing.fileName,
                        previousFilePath: existing.filePath,
                        changedAt: (0, time_1.getCurrentDateTimeSqlWib)(),
                        changeNote: input.changeNote || "Pembaruan materi pembelajaran"
                    });
                    existing.uploadedByAccountId = input.uploadedByAccountId;
                    existing.summary = input.summary;
                    existing.fileName = input.fileName;
                    existing.storedFileName = input.storedFileName;
                    existing.filePath = input.filePath;
                    existing.mimeType = input.mimeType;
                    existing.fileSize = input.fileSize;
                    existing.submittedDateTime = input.submittedDateTime;
                }
                else {
                    db.materials.unshift({
                        id: nextId(),
                        sessionId: sess.id,
                        uploadedByAccountId: input.uploadedByAccountId,
                        summary: input.summary,
                        fileName: input.fileName,
                        storedFileName: input.storedFileName,
                        filePath: input.filePath,
                        mimeType: input.mimeType,
                        fileSize: input.fileSize,
                        submittedDateTime: input.submittedDateTime
                    });
                }
                sess.status = "selesai";
                flush();
                return mapMaterialFromSession(sess);
            }
        },
        corrections: {
            async findAll(filter) {
                return db.corrections
                    .map(mapCorrection)
                    .filter((c) => {
                    if (filter?.status && c.status !== filter.status)
                        return false;
                    if (filter?.requesterAccountId !== undefined && c.requesterAccountId !== filter.requesterAccountId)
                        return false;
                    if (filter?.employeeId !== undefined && c.employeeId !== filter.employeeId)
                        return false;
                    return true;
                })
                    .sort((a, b) => b.id - a.id);
            },
            async findById(id) {
                const found = db.corrections.find((c) => c.id === id);
                return found ? mapCorrection(found) : null;
            },
            async create(input) {
                const att = db.attendances.find((a) => a.id === input.attendanceId);
                if (!att)
                    throw errors_1.AppError.notFound("Data presensi tidak ditemukan.");
                const created = {
                    id: nextId(),
                    attendanceId: input.attendanceId,
                    requesterAccountId: input.requesterAccountId,
                    reason: input.reason,
                    proposedCheckInDateTime: input.proposedCheckInDateTime,
                    status: "menunggu",
                    reviewerAccountId: null,
                    reviewNote: "",
                    requestedAt: (0, time_1.getCurrentDateTimeSqlWib)(),
                    reviewedAt: null
                };
                db.corrections.unshift(created);
                flush();
                return mapCorrection(created);
            },
            async review(id, input) {
                const rec = db.corrections.find((c) => c.id === id);
                if (!rec)
                    return null;
                if (rec.status !== "menunggu") {
                    throw errors_1.AppError.conflict(`Pengajuan koreksi ini sudah berstatus "${rec.status}".`);
                }
                rec.status = input.status;
                rec.reviewerAccountId = input.reviewerAccountId;
                rec.reviewNote = input.reviewNote;
                rec.reviewedAt = (0, time_1.getCurrentDateTimeSqlWib)();
                if (input.status === "disetujui" && rec.proposedCheckInDateTime) {
                    const att = db.attendances.find((a) => a.id === rec.attendanceId);
                    if (att) {
                        att.checkInDateTime = rec.proposedCheckInDateTime;
                    }
                }
                flush();
                return mapCorrection(rec);
            }
        },
        auditLogs: {
            async findAll(filter) {
                const q = filter?.search?.trim().toLowerCase() ?? "";
                return db.auditLogs
                    .filter((log) => {
                    if (filter?.date && !log.timestamp.startsWith(filter.date))
                        return false;
                    if (filter?.result && log.result !== filter.result)
                        return false;
                    if (q) {
                        const hay = `${log.username} ${log.action} ${log.entityName ?? ""} ${log.note ?? ""}`.toLowerCase();
                        if (!hay.includes(q))
                            return false;
                    }
                    return true;
                })
                    .map((item) => ({ ...item }));
            },
            async append(data) {
                const created = { id: nextId(), ...data };
                db.auditLogs.unshift(created);
                flush();
                return { ...created };
            }
        }
    };
}
//# sourceMappingURL=mockRepositories.js.map