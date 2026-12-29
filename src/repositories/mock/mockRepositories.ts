import fs from "fs";
import path from "path";
import { env } from "../../config/env";
import {
  Attendance,
  AttendanceCorrection,
  AuditLog,
  ClassRoom,
  Employee,
  LessonSession,
  Material,
  MaterialRevision,
  ROLE_DISPLAY_NAMES,
  Schedule,
  Subject,
  TeacherSubjectAssignment,
  User
} from "../../types/domain";
import {
  AttendanceFilter,
  AuditFilter,
  CorrectionFilter,
  CrudRepository,
  MaterialFilter,
  Repositories
} from "../../types/repositories";
import { AppError } from "../../utils/errors";
import {
  computeAttendanceMetrics,
  computeMaterialMetrics,
  getCurrentDateTimeSqlWib,
  getDayNameFromIsoDate,
  getTodayIsoWib,
  toHM
} from "../../utils/time";
import { createSeedData, MockDbSnapshot, MockUserRow } from "./seed";

function loadSnapshot(filePath: string, persist: boolean): MockDbSnapshot {
  if (persist && fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as MockDbSnapshot;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.sessions) && Array.isArray(parsed.corrections)) {
        return parsed;
      }
    } catch {
      // Jatuh kembali ke seed jika snapshot versi lama tidak kompatibel
    }
  }
  const seeded = createSeedData();
  if (persist) {
    saveSnapshot(filePath, seeded);
  }
  return seeded;
}

function saveSnapshot(filePath: string, snapshot: MockDbSnapshot): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), "utf8");
}

export function createMockRepositories(options?: { persist?: boolean; filePath?: string }): Repositories {
  const persist = options?.persist ?? env.NODE_ENV !== "test";
  const filePath = options?.filePath ?? env.mockDbFileAbsolute;
  const db: MockDbSnapshot = loadSnapshot(filePath, persist);

  const flush = (): void => {
    if (persist) saveSnapshot(filePath, db);
  };

  const nextId = (): number => {
    db.nextId += 1;
    return db.nextId;
  };

  const mapUser = (u: MockUserRow): User => {
    const emp = u.pegawaiId ? db.employees.find((e) => e.id === u.pegawaiId) : undefined;
    return {
      id: u.id,
      pegawaiId: u.pegawaiId,
      pegawaiName: emp ? emp.name : null,
      username: u.username,
      passwordHash: u.passwordHash,
      name: emp ? emp.name : u.username,
      role: u.role,
      roleName: ROLE_DISPLAY_NAMES[u.role],
      status: u.status,
      loginTerakhir: u.loginTerakhir,
      createdAt: u.createdAt
    };
  };

  const mapSchedule = (s: MockDbSnapshot["schedules"][number]): Schedule => {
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
      startTime: toHM(s.startTime),
      endTime: toHM(s.endTime),
      status: s.status,
      teacher: emp?.name ?? "—",
      teacherUsername: acc?.username ?? null,
      subject: subj?.name ?? "—",
      className: cls?.name ?? "—"
    };
  };

  const ensureAssignment = (employeeId: number, subjectId: number): void => {
    const exists = db.assignments.some((a) => a.employeeId === employeeId && a.subjectId === subjectId);
    if (!exists) {
      const emp = db.employees.find((e) => e.id === employeeId);
      const subj = db.subjects.find((s) => s.id === subjectId);
      db.assignments.unshift({
        employeeId,
        employeeName: emp?.name ?? "—",
        subjectId,
        subjectName: subj?.name ?? "—",
        assignedDate: getTodayIsoWib()
      });
    }
  };

  const ensureSessionsForDate = async (date: string): Promise<void> => {
    const dayName = getDayNameFromIsoDate(date);
    let changed = false;
    for (const s of db.schedules) {
      if (s.status !== "aktif" || s.day !== dayName) continue;
      const exists = db.sessions.some((sess) => sess.scheduleId === s.id && sess.date === date);
      if (!exists) {
        db.sessions.unshift({
          id: nextId(),
          scheduleId: s.id,
          date,
          employeeId: s.employeeId,
          subjectId: s.subjectId,
          classId: s.classId,
          startTime: toHM(s.startTime),
          endTime: toHM(s.endTime),
          status: "terjadwal"
        });
        changed = true;
      }
    }
    if (changed) flush();
  };

  const ensureSessionForScheduleDate = (scheduleId: number, date: string): LessonSession => {
    const existing = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
    if (existing) return existing;
    const sched = db.schedules.find((s) => s.id === scheduleId);
    if (!sched) throw AppError.notFound("Jadwal pelajaran tidak ditemukan.");
    const created: LessonSession = {
      id: nextId(),
      scheduleId: sched.id,
      date,
      employeeId: sched.employeeId,
      subjectId: sched.subjectId,
      classId: sched.classId,
      startTime: toHM(sched.startTime),
      endTime: toHM(sched.endTime),
      status: "terjadwal"
    };
    db.sessions.unshift(created);
    flush();
    return created;
  };

  const mapAttendanceFromSession = (sess: LessonSession): Attendance => {
    const emp = db.employees.find((e) => e.id === sess.employeeId);
    const subj = db.subjects.find((m) => m.id === sess.subjectId);
    const cls = db.classes.find((k) => k.id === sess.classId);
    const acc = db.users.find((u) => u.pegawaiId === sess.employeeId);
    const rec = db.attendances.find((a) => a.sessionId === sess.id);
    const metrics = computeAttendanceMetrics(rec?.checkInDateTime ?? null, toHM(sess.startTime));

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
      startTime: toHM(sess.startTime),
      endTime: toHM(sess.endTime),
      checkInTime: metrics.checkInTime,
      checkInDateTime: rec?.checkInDateTime ?? null,
      metodePresensi: rec?.metodePresensi ?? "mandiri",
      note: rec?.note ?? "",
      status: metrics.status,
      lateMinutes: metrics.lateMinutes
    };
  };

  const mapMaterialFromSession = (sess: LessonSession): Material => {
    const emp = db.employees.find((e) => e.id === sess.employeeId);
    const subj = db.subjects.find((m) => m.id === sess.subjectId);
    const cls = db.classes.find((k) => k.id === sess.classId);
    const acc = db.users.find((u) => u.pegawaiId === sess.employeeId);
    const rec = db.materials.find((m) => m.sessionId === sess.id);
    const metrics = computeMaterialMetrics(rec?.submittedDateTime ?? null, toHM(sess.endTime), env.MATERIAL_GRACE_MINUTES);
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

  const mapCorrection = (c: MockDbSnapshot["corrections"][number]): AttendanceCorrection => {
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

  function makeSimpleCrudRepo<T extends { id: number }>(
    getList: () => T[],
    setList: (items: T[]) => void,
    checkDeleteRef?: (id: number) => void
  ): CrudRepository<T> {
    return {
      async findAll() {
        return getList().map((item) => ({ ...item }));
      },
      async findById(id) {
        const found = getList().find((item) => item.id === id);
        return found ? { ...found } : null;
      },
      async create(data) {
        const created = { id: nextId(), ...data } as T;
        setList([created, ...getList()]);
        flush();
        return { ...created };
      },
      async update(id, data) {
        const list = getList();
        const index = list.findIndex((item) => item.id === id);
        if (index === -1) return null;
        const updated = { ...list[index]!, ...data, id } as T;
        list[index] = updated;
        flush();
        return { ...updated };
      },
      async delete(id) {
        if (checkDeleteRef) checkDeleteRef(id);
        const list = getList();
        const next = list.filter((item) => item.id !== id);
        if (next.length === list.length) return false;
        setList(next);
        flush();
        return true;
      }
    };
  }

  return {
    driver: "mock",

    employees: makeSimpleCrudRepo<Employee>(
      () => db.employees,
      (items) => { db.employees = items; },
      (id) => {
        const usedIn =
          db.users.some((u) => u.pegawaiId === id) ||
          db.schedules.some((s) => s.employeeId === id) ||
          db.assignments.some((a) => a.employeeId === id) ||
          db.sessions.some((s) => s.employeeId === id);
        if (usedIn) {
          throw AppError.conflict("Pegawai masih terkait dengan akun, penugasan, jadwal, atau sesi pelajaran.");
        }
      }
    ),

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
            throw AppError.badRequest("Pegawai terkait tidak ditemukan.");
          }
          if (db.users.some((u) => u.pegawaiId === data.pegawaiId)) {
            throw AppError.conflict("Pegawai tersebut sudah memiliki akun pengguna.");
          }
        }
        const created: MockUserRow = {
          id: nextId(),
          pegawaiId: data.pegawaiId,
          username: data.username,
          passwordHash: data.passwordHash,
          role: data.role,
          status: data.status,
          loginTerakhir: null,
          createdAt: getCurrentDateTimeSqlWib()
        };
        db.users.unshift(created);
        flush();
        return mapUser(created);
      },
      async update(id, data) {
        const idx = db.users.findIndex((u) => u.id === id);
        if (idx === -1) return null;
        const current = db.users[idx]!;
        if (data.pegawaiId !== undefined && data.pegawaiId !== null) {
          if (!db.employees.some((e) => e.id === data.pegawaiId)) {
            throw AppError.badRequest("Pegawai terkait tidak ditemukan.");
          }
          if (db.users.some((u) => u.pegawaiId === data.pegawaiId && u.id !== id)) {
            throw AppError.conflict("Pegawai tersebut sudah terhubung dengan akun lain.");
          }
        }
        const updated: MockUserRow = {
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
        const usedIn =
          db.materials.some((m) => m.uploadedByAccountId === id) ||
          db.materialRevisions.some((r) => r.changedByAccountId === id) ||
          db.corrections.some((c) => c.requesterAccountId === id || c.reviewerAccountId === id);
        if (usedIn) {
          throw AppError.conflict("Akun masih memiliki riwayat materi atau koreksi presensi. Ubah status menjadi nonaktif.");
        }
        const next = db.users.filter((u) => u.id !== id);
        if (next.length === db.users.length) return false;
        db.users = next;
        flush();
        return true;
      },
      async touchLastLogin(id) {
        const found = db.users.find((u) => u.id === id);
        if (found) {
          found.loginTerakhir = getCurrentDateTimeSqlWib();
          flush();
        }
      }
    },

    classes: makeSimpleCrudRepo<ClassRoom>(
      () => db.classes,
      (items) => { db.classes = items; },
      (id) => {
        if (db.schedules.some((s) => s.classId === id) || db.sessions.some((s) => s.classId === id)) {
          throw AppError.conflict("Kelas masih digunakan oleh jadwal atau sesi pelajaran.");
        }
      }
    ),

    subjects: makeSimpleCrudRepo<Subject>(
      () => db.subjects,
      (items) => { db.subjects = items; },
      (id) => {
        if (
          db.assignments.some((a) => a.subjectId === id) ||
          db.schedules.some((s) => s.subjectId === id) ||
          db.sessions.some((s) => s.subjectId === id)
        ) {
          throw AppError.conflict("Mata pelajaran masih digunakan oleh penugasan guru, jadwal, atau sesi pelajaran.");
        }
      }
    ),

    assignments: {
      async findAll(): Promise<TeacherSubjectAssignment[]> {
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
        if (!emp || !subj) throw AppError.badRequest("Pegawai atau mata pelajaran tidak ditemukan.");
        const existing = db.assignments.find((a) => a.employeeId === employeeId && a.subjectId === subjectId);
        if (existing) return { ...existing, employeeName: emp.name, subjectName: subj.name };
        const created: TeacherSubjectAssignment = {
          employeeId,
          employeeName: emp.name,
          subjectId,
          subjectName: subj.name,
          assignedDate: assignedDate ?? getTodayIsoWib()
        };
        db.assignments.unshift(created);
        flush();
        return { ...created };
      },
      async remove(employeeId, subjectId) {
        const usedInSchedule = db.schedules.some((s) => s.employeeId === employeeId && s.subjectId === subjectId);
        if (usedInSchedule) {
          throw AppError.conflict("Penugasan tidak dapat dihapus karena masih dipakai oleh jadwal pelajaran.");
        }
        const next = db.assignments.filter((a) => !(a.employeeId === employeeId && a.subjectId === subjectId));
        if (next.length === db.assignments.length) return false;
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
        if (!db.employees.some((e) => e.id === data.employeeId)) throw AppError.badRequest("Guru tidak ditemukan.");
        if (!db.subjects.some((s) => s.id === data.subjectId)) throw AppError.badRequest("Mata pelajaran tidak ditemukan.");
        if (!db.classes.some((c) => c.id === data.classId)) throw AppError.badRequest("Kelas tidak ditemukan.");
        ensureAssignment(data.employeeId, data.subjectId);
        const created = {
          id: nextId(),
          employeeId: data.employeeId,
          subjectId: data.subjectId,
          classId: data.classId,
          day: data.day,
          startTime: toHM(data.startTime),
          endTime: toHM(data.endTime),
          status: data.status
        };
        db.schedules.unshift(created);
        flush();
        return mapSchedule(created);
      },
      async update(id, data) {
        const idx = db.schedules.findIndex((s) => s.id === id);
        if (idx === -1) return null;
        const merged = {
          ...db.schedules[idx]!,
          ...data,
          startTime: data.startTime ? toHM(data.startTime) : db.schedules[idx]!.startTime,
          endTime: data.endTime ? toHM(data.endTime) : db.schedules[idx]!.endTime,
          id
        };
        ensureAssignment(merged.employeeId, merged.subjectId);
        db.schedules[idx] = merged;
        flush();
        return mapSchedule(merged);
      },
      async delete(id) {
        if (db.sessions.some((s) => s.scheduleId === id)) {
          throw AppError.conflict("Jadwal sudah memiliki riwayat sesi pelajaran. Nonaktifkan status jadwal sebagai gantinya.");
        }
        const next = db.schedules.filter((s) => s.id !== id);
        if (next.length === db.schedules.length) return false;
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
      async findAll(filter?: AttendanceFilter) {
        const q = filter?.search?.trim().toLowerCase() ?? "";
        return db.sessions
          .map(mapAttendanceFromSession)
          .filter((row) => {
            if (filter?.employeeId !== undefined && row.employeeId !== filter.employeeId) return false;
            if (filter?.date && row.date !== filter.date) return false;
            if (filter?.className && row.className !== filter.className) return false;
            if (filter?.status && row.status !== filter.status) return false;
            if (q) {
              const hay = `${row.teacher} ${row.subject} ${row.className} ${row.note}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => (b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime)));
      },
      async findById(id) {
        const rec = db.attendances.find((a) => a.id === id);
        if (!rec) return null;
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
          throw AppError.conflict(
            `Presensi sesi ini sudah tercatat pada pukul ${toHM(existing.checkInDateTime)} WIB.`
          );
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
      async findAll(filter?: MaterialFilter) {
        const q = filter?.search?.trim().toLowerCase() ?? "";
        return db.sessions
          .map(mapMaterialFromSession)
          .filter((row) => {
            if (filter?.employeeId !== undefined && row.employeeId !== filter.employeeId) return false;
            if (filter?.date && row.date !== filter.date) return false;
            if (filter?.className && row.className !== filter.className) return false;
            if (filter?.status && row.status !== filter.status) return false;
            if (q) {
              const hay = `${row.teacher} ${row.subject} ${row.summary} ${row.fileName} ${row.className}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => (b.date.localeCompare(a.date) || a.deadlineAt.localeCompare(b.deadlineAt)));
      },
      async findById(id) {
        const rec = db.materials.find((m) => m.id === id);
        if (!rec) return null;
        const sess = db.sessions.find((s) => s.id === rec.sessionId);
        return sess ? mapMaterialFromSession(sess) : null;
      },
      async findByScheduleAndDate(scheduleId, date) {
        const sess = db.sessions.find((s) => s.scheduleId === scheduleId && s.date === date);
        return sess ? mapMaterialFromSession(sess) : null;
      },
      async findRevisions(materialId): Promise<MaterialRevision[]> {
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
            changedAt: getCurrentDateTimeSqlWib(),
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
        } else {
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
      async findAll(filter?: CorrectionFilter) {
        return db.corrections
          .map(mapCorrection)
          .filter((c) => {
            if (filter?.status && c.status !== filter.status) return false;
            if (filter?.requesterAccountId !== undefined && c.requesterAccountId !== filter.requesterAccountId) return false;
            if (filter?.employeeId !== undefined && c.employeeId !== filter.employeeId) return false;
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
        if (!att) throw AppError.notFound("Data presensi tidak ditemukan.");
        const created = {
          id: nextId(),
          attendanceId: input.attendanceId,
          requesterAccountId: input.requesterAccountId,
          reason: input.reason,
          proposedCheckInDateTime: input.proposedCheckInDateTime,
          status: "menunggu" as const,
          reviewerAccountId: null,
          reviewNote: "",
          requestedAt: getCurrentDateTimeSqlWib(),
          reviewedAt: null
        };
        db.corrections.unshift(created);
        flush();
        return mapCorrection(created);
      },
      async review(id, input) {
        const rec = db.corrections.find((c) => c.id === id);
        if (!rec) return null;
        if (rec.status !== "menunggu") {
          throw AppError.conflict(`Pengajuan koreksi ini sudah berstatus "${rec.status}".`);
        }
        rec.status = input.status;
        rec.reviewerAccountId = input.reviewerAccountId;
        rec.reviewNote = input.reviewNote;
        rec.reviewedAt = getCurrentDateTimeSqlWib();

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
      async findAll(filter?: AuditFilter) {
        const q = filter?.search?.trim().toLowerCase() ?? "";
        return db.auditLogs
          .filter((log) => {
            if (filter?.date && !log.timestamp.startsWith(filter.date)) return false;
            if (filter?.result && log.result !== filter.result) return false;
            if (q) {
              const hay = `${log.username} ${log.action} ${log.entityName ?? ""} ${log.note ?? ""}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .map((item) => ({ ...item }));
      },
      async append(data) {
        const created: AuditLog = { id: nextId(), ...data };
        db.auditLogs.unshift(created);
        flush();
        return { ...created };
      }
    }
  };
}
