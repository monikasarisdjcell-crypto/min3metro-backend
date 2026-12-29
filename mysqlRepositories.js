"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMysqlRepositories = createMysqlRepositories;
const db_1 = require("../../config/db");
const env_1 = require("../../config/env");
const domain_1 = require("../../types/domain");
const errors_1 = require("../../utils/errors");
const time_1 = require("../../utils/time");
function roleFromDb(dbRole) {
    if (dbRole === "kepala_sekolah")
        return "kepala";
    if (dbRole === "operator")
        return "operator";
    return "guru";
}
function roleToDb(role) {
    if (role === "kepala")
        return "kepala_sekolah";
    return role;
}
function safeJsonParse(raw) {
    if (raw === null || raw === undefined || raw === "")
        return null;
    if (typeof raw === "object")
        return raw;
    try {
        return JSON.parse(String(raw));
    }
    catch {
        return String(raw);
    }
}
/**
 * Adapter MySQL/MariaDB yang 100% mengikuti skema asli database `min3_metro`:
 * - pegawai
 * - akun_pengguna (peran: kepala_sekolah | guru | operator, FK pegawai_id UNIQUE)
 * - kelas
 * - mata_pelajaran
 * - pegawai_mata_pelajaran (composite PK)
 * - jadwal_pelajaran (composite FK -> pegawai_mata_pelajaran)
 * - sesi_pelajaran (UNIQUE jadwal_id + tanggal_pelajaran)
 * - presensi_guru (UNIQUE sesi_id, status & keterlambatan dihitung 3NF)
 * - koreksi_presensi
 * - materi_pembelajaran (UNIQUE sesi_id, FK pengunggah_akun_id)
 * - riwayat_materi (otomatis menyimpan versi lama saat materi diperbarui)
 * - log_audit (JSON valid, append-only)
 */
function createMysqlRepositories() {
    const pool = () => (0, db_1.getMysqlPool)();
    const mapEmployee = (r) => ({
        id: Number(r.pegawai_id),
        nomorInduk: r.nomor_induk !== null ? String(r.nomor_induk) : null,
        name: String(r.nama_pegawai),
        jenisPegawai: r.jenis_pegawai,
        createdAt: r.dibuat_pada ? String(r.dibuat_pada) : undefined,
        updatedAt: r.diubah_pada ? String(r.diubah_pada) : undefined
    });
    const mapUser = (r) => {
        const role = roleFromDb(String(r.peran));
        const pegawaiName = r.nama_pegawai ? String(r.nama_pegawai) : null;
        return {
            id: Number(r.akun_pengguna_id),
            pegawaiId: r.pegawai_id !== null ? Number(r.pegawai_id) : null,
            pegawaiName,
            username: String(r.nama_pengguna),
            passwordHash: String(r.kata_sandi_hash),
            name: pegawaiName ?? String(r.nama_pengguna),
            role,
            roleName: domain_1.ROLE_DISPLAY_NAMES[role],
            status: r.status_akun,
            loginTerakhir: r.login_terakhir ? String(r.login_terakhir) : null,
            createdAt: r.dibuat_pada ? String(r.dibuat_pada) : undefined
        };
    };
    const mapClass = (r) => ({
        id: Number(r.kelas_id),
        name: String(r.nama_kelas),
        grade: Number(r.tingkat)
    });
    const mapSubject = (r) => ({
        id: Number(r.mata_pelajaran_id),
        name: String(r.nama_mata_pelajaran)
    });
    const mapSchedule = (r) => ({
        id: Number(r.jadwal_id),
        employeeId: Number(r.pegawai_id),
        subjectId: Number(r.mata_pelajaran_id),
        classId: Number(r.kelas_id),
        day: r.hari,
        startTime: (0, time_1.toHM)(r.jam_mulai),
        endTime: (0, time_1.toHM)(r.jam_selesai),
        status: r.status_jadwal,
        teacher: String(r.nama_pegawai ?? "—"),
        teacherUsername: r.nama_pengguna ? String(r.nama_pengguna) : null,
        subject: String(r.nama_mata_pelajaran ?? "—"),
        className: String(r.nama_kelas ?? "—")
    });
    const mapAttendance = (r) => {
        const startTime = (0, time_1.toHM)(r.jam_mulai);
        const endTime = (0, time_1.toHM)(r.jam_selesai);
        const checkInDateTime = r.waktu_presensi ? String(r.waktu_presensi) : null;
        const metrics = (0, time_1.computeAttendanceMetrics)(checkInDateTime, startTime);
        return {
            id: r.presensi_id ? Number(r.presensi_id) : 0,
            sessionId: Number(r.sesi_id),
            scheduleId: Number(r.jadwal_id),
            date: String(r.tanggal_pelajaran),
            classId: Number(r.kelas_id),
            className: String(r.nama_kelas ?? "—"),
            subjectId: Number(r.mata_pelajaran_id),
            subject: String(r.nama_mata_pelajaran ?? "—"),
            employeeId: Number(r.pegawai_id),
            teacher: String(r.nama_pegawai ?? "—"),
            teacherUsername: r.nama_pengguna ? String(r.nama_pengguna) : null,
            startTime,
            endTime,
            checkInTime: metrics.checkInTime,
            checkInDateTime,
            metodePresensi: r.metode_presensi || "mandiri",
            note: String(r.catatan_guru ?? ""),
            status: metrics.status,
            lateMinutes: metrics.lateMinutes
        };
    };
    const mapMaterial = (r) => {
        const endTime = (0, time_1.toHM)(r.jam_selesai);
        const submittedDateTime = r.waktu_pengumpulan ? String(r.waktu_pengumpulan) : null;
        const metrics = (0, time_1.computeMaterialMetrics)(submittedDateTime, endTime, env_1.env.MATERIAL_GRACE_MINUTES);
        return {
            id: r.materi_id ? Number(r.materi_id) : 0,
            sessionId: Number(r.sesi_id),
            scheduleId: Number(r.jadwal_id),
            uploadedByAccountId: r.pengunggah_akun_id ? Number(r.pengunggah_akun_id) : null,
            date: String(r.tanggal_pelajaran),
            classId: Number(r.kelas_id),
            className: String(r.nama_kelas ?? "—"),
            subjectId: Number(r.mata_pelajaran_id),
            subject: String(r.nama_mata_pelajaran ?? "—"),
            employeeId: Number(r.pegawai_id),
            teacher: String(r.nama_pegawai ?? "—"),
            teacherUsername: r.nama_pengguna ? String(r.nama_pengguna) : null,
            summary: String(r.isi_materi ?? ""),
            fileName: String(r.nama_file_asli ?? ""),
            storedFileName: String(r.nama_file_server ?? ""),
            filePath: String(r.lokasi_file ?? ""),
            mimeType: String(r.tipe_mime ?? ""),
            fileSize: r.ukuran_file_byte ? Number(r.ukuran_file_byte) : 0,
            submittedAt: metrics.submittedAt,
            submittedDateTime,
            deadlineAt: metrics.deadlineAt,
            status: metrics.status,
            revisionCount: Number(r.revision_count ?? 0)
        };
    };
    const mapCorrection = (r) => ({
        id: Number(r.koreksi_id),
        attendanceId: Number(r.presensi_id),
        sessionId: Number(r.sesi_id),
        scheduleId: Number(r.jadwal_id),
        date: String(r.tanggal_pelajaran),
        className: String(r.nama_kelas ?? "—"),
        subject: String(r.nama_mata_pelajaran ?? "—"),
        teacher: String(r.nama_pegawai ?? "—"),
        employeeId: Number(r.pegawai_id),
        requesterAccountId: Number(r.pemohon_akun_id),
        requesterUsername: String(r.pemohon_username ?? "—"),
        reason: String(r.alasan_koreksi),
        currentCheckInDateTime: String(r.waktu_presensi ?? ""),
        proposedCheckInDateTime: r.waktu_presensi_usulan ? String(r.waktu_presensi_usulan) : null,
        status: r.status_koreksi,
        reviewerAccountId: r.peninjau_akun_id !== null ? Number(r.peninjau_akun_id) : null,
        reviewerUsername: r.peninjau_username ? String(r.peninjau_username) : null,
        reviewNote: String(r.catatan_peninjau ?? ""),
        requestedAt: String(r.diajukan_pada),
        reviewedAt: r.ditinjau_pada ? String(r.ditinjau_pada) : null
    });
    const mapAudit = (r) => ({
        id: Number(r.log_audit_id),
        accountId: r.akun_pengguna_id !== null ? Number(r.akun_pengguna_id) : null,
        timestamp: String(r.waktu_aktivitas).slice(0, 16),
        username: r.nama_pengguna ? String(r.nama_pengguna) : "sistem",
        action: String(r.aktivitas),
        entityName: r.nama_entitas ? String(r.nama_entitas) : null,
        affectedId: r.id_data_terpengaruh ? String(r.id_data_terpengaruh) : null,
        beforeJson: safeJsonParse(r.nilai_sebelum),
        afterJson: safeJsonParse(r.nilai_sesudah),
        result: r.hasil_aktivitas,
        note: r.keterangan ? String(r.keterangan) : null
    });
    const USER_SELECT = `
    SELECT a.*, p.nama_pegawai
    FROM akun_pengguna a
    LEFT JOIN pegawai p ON p.pegawai_id = a.pegawai_id
  `;
    const SCHEDULE_SELECT = `
    SELECT j.*, p.nama_pegawai, mp.nama_mata_pelajaran, k.nama_kelas, a.nama_pengguna
    FROM jadwal_pelajaran j
    JOIN pegawai p ON p.pegawai_id = j.pegawai_id
    JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = j.mata_pelajaran_id
    JOIN kelas k ON k.kelas_id = j.kelas_id
    LEFT JOIN akun_pengguna a ON a.pegawai_id = j.pegawai_id
  `;
    const ATTENDANCE_SELECT = `
    SELECT
      s.sesi_id, s.jadwal_id, s.tanggal_pelajaran, s.pegawai_id, s.mata_pelajaran_id, s.kelas_id,
      s.jam_mulai, s.jam_selesai,
      p.nama_pegawai, mp.nama_mata_pelajaran, k.nama_kelas, a.nama_pengguna,
      pr.presensi_id, pr.waktu_presensi, pr.metode_presensi, pr.catatan_guru
    FROM sesi_pelajaran s
    JOIN pegawai p ON p.pegawai_id = s.pegawai_id
    JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = s.mata_pelajaran_id
    JOIN kelas k ON k.kelas_id = s.kelas_id
    LEFT JOIN akun_pengguna a ON a.pegawai_id = s.pegawai_id
    LEFT JOIN presensi_guru pr ON pr.sesi_id = s.sesi_id
  `;
    const MATERIAL_SELECT = `
    SELECT
      s.sesi_id, s.jadwal_id, s.tanggal_pelajaran, s.pegawai_id, s.mata_pelajaran_id, s.kelas_id,
      s.jam_mulai, s.jam_selesai,
      p.nama_pegawai, mp.nama_mata_pelajaran, k.nama_kelas, a.nama_pengguna,
      m.materi_id, m.pengunggah_akun_id, m.isi_materi, m.nama_file_asli, m.nama_file_server,
      m.lokasi_file, m.tipe_mime, m.ukuran_file_byte, m.waktu_pengumpulan,
      (SELECT COUNT(*) FROM riwayat_materi rm WHERE rm.materi_id = m.materi_id) AS revision_count
    FROM sesi_pelajaran s
    JOIN pegawai p ON p.pegawai_id = s.pegawai_id
    JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = s.mata_pelajaran_id
    JOIN kelas k ON k.kelas_id = s.kelas_id
    LEFT JOIN akun_pengguna a ON a.pegawai_id = s.pegawai_id
    LEFT JOIN materi_pembelajaran m ON m.sesi_id = s.sesi_id
  `;
    const CORRECTION_SELECT = `
    SELECT
      kp.*,
      pr.waktu_presensi,
      s.sesi_id, s.jadwal_id, s.tanggal_pelajaran, s.pegawai_id,
      p.nama_pegawai, mp.nama_mata_pelajaran, k.nama_kelas,
      req.nama_pengguna AS pemohon_username,
      rev.nama_pengguna AS peninjau_username
    FROM koreksi_presensi kp
    JOIN presensi_guru pr ON pr.presensi_id = kp.presensi_id
    JOIN sesi_pelajaran s ON s.sesi_id = pr.sesi_id
    JOIN pegawai p ON p.pegawai_id = s.pegawai_id
    JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = s.mata_pelajaran_id
    JOIN kelas k ON k.kelas_id = s.kelas_id
    JOIN akun_pengguna req ON req.akun_pengguna_id = kp.pemohon_akun_id
    LEFT JOIN akun_pengguna rev ON rev.akun_pengguna_id = kp.peninjau_akun_id
  `;
    async function ensureAssignment(conn, employeeId, subjectId) {
        await conn.query("INSERT IGNORE INTO pegawai_mata_pelajaran (pegawai_id, mata_pelajaran_id, ditetapkan_pada) VALUES (?, ?, CURDATE())", [employeeId, subjectId]);
    }
    async function ensureSessionsForDate(date) {
        const dayName = (0, time_1.getDayNameFromIsoDate)(date);
        await pool().query(`INSERT IGNORE INTO sesi_pelajaran
       (jadwal_id, tanggal_pelajaran, pegawai_id, mata_pelajaran_id, kelas_id, jam_mulai, jam_selesai, status_sesi)
       SELECT jadwal_id, ?, pegawai_id, mata_pelajaran_id, kelas_id, jam_mulai, jam_selesai, 'terjadwal'
       FROM jadwal_pelajaran
       WHERE hari = ? AND status_jadwal = 'aktif'`, [date, dayName]);
    }
    async function ensureSessionId(conn, scheduleId, date) {
        const [existing] = await conn.query("SELECT sesi_id FROM sesi_pelajaran WHERE jadwal_id = ? AND tanggal_pelajaran = ? LIMIT 1", [scheduleId, date]);
        if (existing[0])
            return Number(existing[0].sesi_id);
        const [schedRows] = await conn.query("SELECT pegawai_id, mata_pelajaran_id, kelas_id, jam_mulai, jam_selesai FROM jadwal_pelajaran WHERE jadwal_id = ? LIMIT 1", [scheduleId]);
        const sched = schedRows[0];
        if (!sched)
            throw errors_1.AppError.notFound("Jadwal pelajaran tidak ditemukan.");
        await conn.query(`INSERT IGNORE INTO sesi_pelajaran
       (jadwal_id, tanggal_pelajaran, pegawai_id, mata_pelajaran_id, kelas_id, jam_mulai, jam_selesai, status_sesi)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'terjadwal')`, [scheduleId, date, sched.pegawai_id, sched.mata_pelajaran_id, sched.kelas_id, sched.jam_mulai, sched.jam_selesai]);
        const [after] = await conn.query("SELECT sesi_id FROM sesi_pelajaran WHERE jadwal_id = ? AND tanggal_pelajaran = ? LIMIT 1", [scheduleId, date]);
        if (!after[0])
            throw errors_1.AppError.conflict("Gagal menyiapkan sesi pelajaran.");
        return Number(after[0].sesi_id);
    }
    return {
        driver: "mysql",
        employees: {
            async findAll() {
                const [rows] = await pool().query("SELECT * FROM pegawai ORDER BY pegawai_id DESC");
                return rows.map(mapEmployee);
            },
            async findById(id) {
                const [rows] = await pool().query("SELECT * FROM pegawai WHERE pegawai_id = ? LIMIT 1", [id]);
                return rows[0] ? mapEmployee(rows[0]) : null;
            },
            async create(data) {
                const [res] = await pool().query("INSERT INTO pegawai (nomor_induk, nama_pegawai, jenis_pegawai) VALUES (?, ?, ?)", [data.nomorInduk || null, data.name, data.jenisPegawai]);
                return { id: res.insertId, nomorInduk: data.nomorInduk || null, name: data.name, jenisPegawai: data.jenisPegawai };
            },
            async update(id, data) {
                const existing = await this.findById(id);
                if (!existing)
                    return null;
                const merged = { ...existing, ...data };
                await pool().query("UPDATE pegawai SET nomor_induk = ?, nama_pegawai = ?, jenis_pegawai = ? WHERE pegawai_id = ?", [merged.nomorInduk || null, merged.name, merged.jenisPegawai, id]);
                return merged;
            },
            async delete(id) {
                const [res] = await pool().query("DELETE FROM pegawai WHERE pegawai_id = ?", [id]);
                return res.affectedRows > 0;
            }
        },
        users: {
            async findAll() {
                const [rows] = await pool().query(`${USER_SELECT} ORDER BY a.akun_pengguna_id DESC`);
                return rows.map(mapUser);
            },
            async findById(id) {
                const [rows] = await pool().query(`${USER_SELECT} WHERE a.akun_pengguna_id = ? LIMIT 1`, [id]);
                return rows[0] ? mapUser(rows[0]) : null;
            },
            async findByUsername(username) {
                const [rows] = await pool().query(`${USER_SELECT} WHERE a.nama_pengguna = ? LIMIT 1`, [username]);
                return rows[0] ? mapUser(rows[0]) : null;
            },
            async findByPegawaiId(pegawaiId) {
                const [rows] = await pool().query(`${USER_SELECT} WHERE a.pegawai_id = ? LIMIT 1`, [pegawaiId]);
                return rows[0] ? mapUser(rows[0]) : null;
            },
            async create(data) {
                const [res] = await pool().query("INSERT INTO akun_pengguna (pegawai_id, nama_pengguna, kata_sandi_hash, peran, status_akun) VALUES (?, ?, ?, ?, ?)", [data.pegawaiId, data.username, data.passwordHash, roleToDb(data.role), data.status]);
                const created = await this.findById(res.insertId);
                return created;
            },
            async update(id, data) {
                const existing = await this.findById(id);
                if (!existing)
                    return null;
                await pool().query("UPDATE akun_pengguna SET pegawai_id = ?, nama_pengguna = ?, kata_sandi_hash = ?, peran = ?, status_akun = ? WHERE akun_pengguna_id = ?", [
                    data.pegawaiId !== undefined ? data.pegawaiId : existing.pegawaiId,
                    data.username ?? existing.username,
                    data.passwordHash ?? existing.passwordHash,
                    roleToDb(data.role ?? existing.role),
                    data.status ?? existing.status,
                    id
                ]);
                return this.findById(id);
            },
            async delete(id) {
                const [res] = await pool().query("DELETE FROM akun_pengguna WHERE akun_pengguna_id = ?", [id]);
                return res.affectedRows > 0;
            },
            async touchLastLogin(id) {
                await pool().query("UPDATE akun_pengguna SET login_terakhir = NOW() WHERE akun_pengguna_id = ?", [id]);
            }
        },
        classes: {
            async findAll() {
                const [rows] = await pool().query("SELECT * FROM kelas ORDER BY tingkat ASC, nama_kelas ASC");
                return rows.map(mapClass);
            },
            async findById(id) {
                const [rows] = await pool().query("SELECT * FROM kelas WHERE kelas_id = ? LIMIT 1", [id]);
                return rows[0] ? mapClass(rows[0]) : null;
            },
            async create(data) {
                const [res] = await pool().query("INSERT INTO kelas (nama_kelas, tingkat) VALUES (?, ?)", [data.name, data.grade]);
                return { id: res.insertId, name: data.name, grade: data.grade };
            },
            async update(id, data) {
                const existing = await this.findById(id);
                if (!existing)
                    return null;
                const merged = { ...existing, ...data };
                await pool().query("UPDATE kelas SET nama_kelas = ?, tingkat = ? WHERE kelas_id = ?", [merged.name, merged.grade, id]);
                return merged;
            },
            async delete(id) {
                const [res] = await pool().query("DELETE FROM kelas WHERE kelas_id = ?", [id]);
                return res.affectedRows > 0;
            }
        },
        subjects: {
            async findAll() {
                const [rows] = await pool().query("SELECT * FROM mata_pelajaran ORDER BY nama_mata_pelajaran ASC");
                return rows.map(mapSubject);
            },
            async findById(id) {
                const [rows] = await pool().query("SELECT * FROM mata_pelajaran WHERE mata_pelajaran_id = ? LIMIT 1", [id]);
                return rows[0] ? mapSubject(rows[0]) : null;
            },
            async create(data) {
                const [res] = await pool().query("INSERT INTO mata_pelajaran (nama_mata_pelajaran) VALUES (?)", [data.name]);
                return { id: res.insertId, name: data.name };
            },
            async update(id, data) {
                const existing = await this.findById(id);
                if (!existing)
                    return null;
                const merged = { ...existing, ...data };
                await pool().query("UPDATE mata_pelajaran SET nama_mata_pelajaran = ? WHERE mata_pelajaran_id = ?", [merged.name, id]);
                return merged;
            },
            async delete(id) {
                const [res] = await pool().query("DELETE FROM mata_pelajaran WHERE mata_pelajaran_id = ?", [id]);
                return res.affectedRows > 0;
            }
        },
        assignments: {
            async findAll() {
                const [rows] = await pool().query(`SELECT pmp.pegawai_id, pmp.mata_pelajaran_id, pmp.ditetapkan_pada,
                  p.nama_pegawai, mp.nama_mata_pelajaran
           FROM pegawai_mata_pelajaran pmp
           JOIN pegawai p ON p.pegawai_id = pmp.pegawai_id
           JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = pmp.mata_pelajaran_id
           ORDER BY p.nama_pegawai ASC, mp.nama_mata_pelajaran ASC`);
                return rows.map((r) => ({
                    employeeId: Number(r.pegawai_id),
                    employeeName: String(r.nama_pegawai),
                    subjectId: Number(r.mata_pelajaran_id),
                    subjectName: String(r.nama_mata_pelajaran),
                    assignedDate: r.ditetapkan_pada ? String(r.ditetapkan_pada) : null
                }));
            },
            async assign(employeeId, subjectId, assignedDate = null) {
                await pool().query(`INSERT INTO pegawai_mata_pelajaran (pegawai_id, mata_pelajaran_id, ditetapkan_pada)
           VALUES (?, ?, COALESCE(?, CURDATE()))
           ON DUPLICATE KEY UPDATE ditetapkan_pada = COALESCE(ditetapkan_pada, VALUES(ditetapkan_pada))`, [employeeId, subjectId, assignedDate]);
                const [rows] = await pool().query(`SELECT pmp.pegawai_id, pmp.mata_pelajaran_id, pmp.ditetapkan_pada,
                  p.nama_pegawai, mp.nama_mata_pelajaran
           FROM pegawai_mata_pelajaran pmp
           JOIN pegawai p ON p.pegawai_id = pmp.pegawai_id
           JOIN mata_pelajaran mp ON mp.mata_pelajaran_id = pmp.mata_pelajaran_id
           WHERE pmp.pegawai_id = ? AND pmp.mata_pelajaran_id = ? LIMIT 1`, [employeeId, subjectId]);
                const r = rows[0];
                return {
                    employeeId: Number(r.pegawai_id),
                    employeeName: String(r.nama_pegawai),
                    subjectId: Number(r.mata_pelajaran_id),
                    subjectName: String(r.nama_mata_pelajaran),
                    assignedDate: r.ditetapkan_pada ? String(r.ditetapkan_pada) : null
                };
            },
            async remove(employeeId, subjectId) {
                const [res] = await pool().query("DELETE FROM pegawai_mata_pelajaran WHERE pegawai_id = ? AND mata_pelajaran_id = ?", [employeeId, subjectId]);
                return res.affectedRows > 0;
            }
        },
        schedules: {
            async findAll() {
                const [rows] = await pool().query(`${SCHEDULE_SELECT} ORDER BY FIELD(j.hari,'Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'), j.jam_mulai ASC`);
                return rows.map(mapSchedule);
            },
            async findById(id) {
                const [rows] = await pool().query(`${SCHEDULE_SELECT} WHERE j.jadwal_id = ? LIMIT 1`, [id]);
                return rows[0] ? mapSchedule(rows[0]) : null;
            },
            async create(data) {
                const conn = await pool().getConnection();
                try {
                    await conn.beginTransaction();
                    // Otomatis patuhi composite FK fk_jadwal_penugasan_guru_mapel
                    await ensureAssignment(conn, data.employeeId, data.subjectId);
                    const [res] = await conn.query(`INSERT INTO jadwal_pelajaran (pegawai_id, mata_pelajaran_id, kelas_id, hari, jam_mulai, jam_selesai, status_jadwal)
             VALUES (?, ?, ?, ?, ?, ?, ?)`, [data.employeeId, data.subjectId, data.classId, data.day, data.startTime, data.endTime, data.status]);
                    await conn.commit();
                    return (await this.findById(res.insertId));
                }
                catch (err) {
                    await conn.rollback();
                    throw err;
                }
                finally {
                    conn.release();
                }
            },
            async update(id, data) {
                const existing = await this.findById(id);
                if (!existing)
                    return null;
                const conn = await pool().getConnection();
                try {
                    await conn.beginTransaction();
                    const employeeId = data.employeeId ?? existing.employeeId;
                    const subjectId = data.subjectId ?? existing.subjectId;
                    await ensureAssignment(conn, employeeId, subjectId);
                    await conn.query(`UPDATE jadwal_pelajaran
             SET pegawai_id = ?, mata_pelajaran_id = ?, kelas_id = ?, hari = ?, jam_mulai = ?, jam_selesai = ?, status_jadwal = ?
             WHERE jadwal_id = ?`, [
                        employeeId,
                        subjectId,
                        data.classId ?? existing.classId,
                        data.day ?? existing.day,
                        data.startTime ?? existing.startTime,
                        data.endTime ?? existing.endTime,
                        data.status ?? existing.status,
                        id
                    ]);
                    await conn.commit();
                    return await this.findById(id);
                }
                catch (err) {
                    await conn.rollback();
                    throw err;
                }
                finally {
                    conn.release();
                }
            },
            async delete(id) {
                const [res] = await pool().query("DELETE FROM jadwal_pelajaran WHERE jadwal_id = ?", [id]);
                return res.affectedRows > 0;
            }
        },
        attendances: {
            ensureSessionsForDate,
            async findSessionByScheduleAndDate(scheduleId, date) {
                const [rows] = await pool().query("SELECT * FROM sesi_pelajaran WHERE jadwal_id = ? AND tanggal_pelajaran = ? LIMIT 1", [scheduleId, date]);
                const r = rows[0];
                if (!r)
                    return null;
                return {
                    id: Number(r.sesi_id),
                    scheduleId: Number(r.jadwal_id),
                    date: String(r.tanggal_pelajaran),
                    employeeId: Number(r.pegawai_id),
                    subjectId: Number(r.mata_pelajaran_id),
                    classId: Number(r.kelas_id),
                    startTime: (0, time_1.toHM)(r.jam_mulai),
                    endTime: (0, time_1.toHM)(r.jam_selesai),
                    status: r.status_sesi
                };
            },
            async findAll(filter) {
                const clauses = [];
                const params = [];
                if (filter?.employeeId !== undefined) {
                    clauses.push("s.pegawai_id = ?");
                    params.push(filter.employeeId);
                }
                if (filter?.date) {
                    clauses.push("s.tanggal_pelajaran = ?");
                    params.push(filter.date);
                }
                if (filter?.className) {
                    clauses.push("k.nama_kelas = ?");
                    params.push(filter.className);
                }
                if (filter?.search?.trim()) {
                    clauses.push("(p.nama_pegawai LIKE ? OR mp.nama_mata_pelajaran LIKE ? OR k.nama_kelas LIKE ? OR COALESCE(pr.catatan_guru,'') LIKE ?)");
                    const like = `%${filter.search.trim()}%`;
                    params.push(like, like, like, like);
                }
                const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
                const [rows] = await pool().query(`${ATTENDANCE_SELECT} ${where} ORDER BY s.tanggal_pelajaran DESC, s.jam_mulai ASC`, params);
                const mapped = rows.map(mapAttendance);
                return filter?.status ? mapped.filter((m) => m.status === filter.status) : mapped;
            },
            async findById(id) {
                const [rows] = await pool().query(`${ATTENDANCE_SELECT} WHERE pr.presensi_id = ? LIMIT 1`, [id]);
                return rows[0] ? mapAttendance(rows[0]) : null;
            },
            async findByScheduleAndDate(scheduleId, date) {
                const [rows] = await pool().query(`${ATTENDANCE_SELECT} WHERE s.jadwal_id = ? AND s.tanggal_pelajaran = ? LIMIT 1`, [scheduleId, date]);
                return rows[0] ? mapAttendance(rows[0]) : null;
            },
            async recordCheckIn(input) {
                const conn = await pool().getConnection();
                try {
                    await conn.beginTransaction();
                    const sessionId = await ensureSessionId(conn, input.scheduleId, input.date);
                    const [dup] = await conn.query("SELECT presensi_id, waktu_presensi FROM presensi_guru WHERE sesi_id = ? LIMIT 1", [sessionId]);
                    if (dup[0]) {
                        throw errors_1.AppError.conflict(`Presensi sesi ini sudah tercatat pada pukul ${(0, time_1.toHM)(dup[0].waktu_presensi)} WIB.`);
                    }
                    await conn.query("INSERT INTO presensi_guru (sesi_id, waktu_presensi, metode_presensi, catatan_guru) VALUES (?, ?, 'mandiri', ?)", [sessionId, input.checkInDateTime, input.note || null]);
                    await conn.query("UPDATE sesi_pelajaran SET status_sesi = 'berlangsung' WHERE sesi_id = ? AND status_sesi = 'terjadwal'", [sessionId]);
                    await conn.commit();
                    return (await this.findByScheduleAndDate(input.scheduleId, input.date));
                }
                catch (err) {
                    await conn.rollback();
                    throw err;
                }
                finally {
                    conn.release();
                }
            }
        },
        materials: {
            ensureSessionsForDate,
            async findAll(filter) {
                const clauses = [];
                const params = [];
                if (filter?.employeeId !== undefined) {
                    clauses.push("s.pegawai_id = ?");
                    params.push(filter.employeeId);
                }
                if (filter?.date) {
                    clauses.push("s.tanggal_pelajaran = ?");
                    params.push(filter.date);
                }
                if (filter?.className) {
                    clauses.push("k.nama_kelas = ?");
                    params.push(filter.className);
                }
                if (filter?.search?.trim()) {
                    clauses.push("(p.nama_pegawai LIKE ? OR mp.nama_mata_pelajaran LIKE ? OR COALESCE(m.isi_materi,'') LIKE ? OR COALESCE(m.nama_file_asli,'') LIKE ? OR k.nama_kelas LIKE ?)");
                    const like = `%${filter.search.trim()}%`;
                    params.push(like, like, like, like, like);
                }
                const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
                const [rows] = await pool().query(`${MATERIAL_SELECT} ${where} ORDER BY s.tanggal_pelajaran DESC, s.jam_selesai ASC`, params);
                const mapped = rows.map(mapMaterial);
                return filter?.status ? mapped.filter((m) => m.status === filter.status) : mapped;
            },
            async findById(id) {
                const [rows] = await pool().query(`${MATERIAL_SELECT} WHERE m.materi_id = ? LIMIT 1`, [id]);
                return rows[0] ? mapMaterial(rows[0]) : null;
            },
            async findByScheduleAndDate(scheduleId, date) {
                const [rows] = await pool().query(`${MATERIAL_SELECT} WHERE s.jadwal_id = ? AND s.tanggal_pelajaran = ? LIMIT 1`, [scheduleId, date]);
                return rows[0] ? mapMaterial(rows[0]) : null;
            },
            async findRevisions(materialId) {
                const [rows] = await pool().query(`SELECT rm.*, a.nama_pengguna AS changed_by_username
           FROM riwayat_materi rm
           JOIN akun_pengguna a ON a.akun_pengguna_id = rm.pengubah_akun_id
           WHERE rm.materi_id = ?
           ORDER BY rm.riwayat_materi_id DESC`, [materialId]);
                return rows.map((r) => ({
                    id: Number(r.riwayat_materi_id),
                    materialId: Number(r.materi_id),
                    changedByAccountId: Number(r.pengubah_akun_id),
                    changedByUsername: String(r.changed_by_username),
                    previousSummary: String(r.isi_materi_sebelumnya ?? ""),
                    previousFileName: String(r.nama_file_sebelumnya ?? ""),
                    previousFilePath: String(r.lokasi_file_sebelumnya ?? ""),
                    changedAt: String(r.diubah_pada),
                    changeNote: String(r.catatan_perubahan ?? "")
                }));
            },
            async upsert(input) {
                const conn = await pool().getConnection();
                try {
                    await conn.beginTransaction();
                    const sessionId = await ensureSessionId(conn, input.scheduleId, input.date);
                    const [existingRows] = await conn.query("SELECT * FROM materi_pembelajaran WHERE sesi_id = ? LIMIT 1", [sessionId]);
                    const existing = existingRows[0];
                    if (existing) {
                        // Auto-simpan versi sebelumnya ke riwayat_materi
                        await conn.query(`INSERT INTO riwayat_materi
               (materi_id, pengubah_akun_id, isi_materi_sebelumnya, nama_file_sebelumnya, lokasi_file_sebelumnya, catatan_perubahan)
               VALUES (?, ?, ?, ?, ?, ?)`, [
                            existing.materi_id,
                            input.uploadedByAccountId,
                            existing.isi_materi,
                            existing.nama_file_asli,
                            existing.lokasi_file,
                            input.changeNote || "Pembaruan materi pembelajaran"
                        ]);
                        await conn.query(`UPDATE materi_pembelajaran
               SET pengunggah_akun_id = ?, isi_materi = ?, nama_file_asli = ?, nama_file_server = ?,
                   lokasi_file = ?, tipe_mime = ?, ukuran_file_byte = ?, waktu_pengumpulan = ?
               WHERE materi_id = ?`, [
                            input.uploadedByAccountId,
                            input.summary || null,
                            input.fileName || null,
                            input.storedFileName || null,
                            input.filePath || null,
                            input.mimeType || null,
                            input.fileSize || null,
                            input.submittedDateTime,
                            existing.materi_id
                        ]);
                    }
                    else {
                        await conn.query(`INSERT INTO materi_pembelajaran
               (sesi_id, pengunggah_akun_id, isi_materi, nama_file_asli, nama_file_server, lokasi_file, tipe_mime, ukuran_file_byte, waktu_pengumpulan)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                            sessionId,
                            input.uploadedByAccountId,
                            input.summary || null,
                            input.fileName || null,
                            input.storedFileName || null,
                            input.filePath || null,
                            input.mimeType || null,
                            input.fileSize || null,
                            input.submittedDateTime
                        ]);
                    }
                    await conn.query("UPDATE sesi_pelajaran SET status_sesi = 'selesai' WHERE sesi_id = ?", [sessionId]);
                    await conn.commit();
                    return (await this.findByScheduleAndDate(input.scheduleId, input.date));
                }
                catch (err) {
                    await conn.rollback();
                    throw err;
                }
                finally {
                    conn.release();
                }
            }
        },
        corrections: {
            async findAll(filter) {
                const clauses = [];
                const params = [];
                if (filter?.status) {
                    clauses.push("kp.status_koreksi = ?");
                    params.push(filter.status);
                }
                if (filter?.requesterAccountId !== undefined) {
                    clauses.push("kp.pemohon_akun_id = ?");
                    params.push(filter.requesterAccountId);
                }
                if (filter?.employeeId !== undefined) {
                    clauses.push("s.pegawai_id = ?");
                    params.push(filter.employeeId);
                }
                const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
                const [rows] = await pool().query(`${CORRECTION_SELECT} ${where} ORDER BY kp.koreksi_id DESC`, params);
                return rows.map(mapCorrection);
            },
            async findById(id) {
                const [rows] = await pool().query(`${CORRECTION_SELECT} WHERE kp.koreksi_id = ? LIMIT 1`, [id]);
                return rows[0] ? mapCorrection(rows[0]) : null;
            },
            async create(input) {
                const [res] = await pool().query(`INSERT INTO koreksi_presensi (presensi_id, pemohon_akun_id, alasan_koreksi, waktu_presensi_usulan, status_koreksi)
           VALUES (?, ?, ?, ?, 'menunggu')`, [input.attendanceId, input.requesterAccountId, input.reason, input.proposedCheckInDateTime]);
                return (await this.findById(res.insertId));
            },
            async review(id, input) {
                const conn = await pool().getConnection();
                try {
                    await conn.beginTransaction();
                    const [rows] = await conn.query("SELECT * FROM koreksi_presensi WHERE koreksi_id = ? LIMIT 1 FOR UPDATE", [id]);
                    const rec = rows[0];
                    if (!rec) {
                        await conn.rollback();
                        return null;
                    }
                    if (rec.status_koreksi !== "menunggu") {
                        throw errors_1.AppError.conflict(`Pengajuan koreksi ini sudah berstatus "${rec.status_koreksi}".`);
                    }
                    await conn.query(`UPDATE koreksi_presensi
             SET status_koreksi = ?, peninjau_akun_id = ?, catatan_peninjau = ?, ditinjau_pada = NOW()
             WHERE koreksi_id = ?`, [input.status, input.reviewerAccountId, input.reviewNote || null, id]);
                    if (input.status === "disetujui" && rec.waktu_presensi_usulan) {
                        await conn.query("UPDATE presensi_guru SET waktu_presensi = ? WHERE presensi_id = ?", [rec.waktu_presensi_usulan, rec.presensi_id]);
                    }
                    await conn.commit();
                    return await this.findById(id);
                }
                catch (err) {
                    await conn.rollback();
                    throw err;
                }
                finally {
                    conn.release();
                }
            }
        },
        auditLogs: {
            async findAll(filter) {
                const clauses = [];
                const params = [];
                if (filter?.date) {
                    clauses.push("DATE(l.waktu_aktivitas) = ?");
                    params.push(filter.date);
                }
                if (filter?.result) {
                    clauses.push("l.hasil_aktivitas = ?");
                    params.push(filter.result);
                }
                if (filter?.search?.trim()) {
                    clauses.push("(COALESCE(a.nama_pengguna,'sistem') LIKE ? OR l.aktivitas LIKE ? OR COALESCE(l.nama_entitas,'') LIKE ? OR COALESCE(l.keterangan,'') LIKE ?)");
                    const like = `%${filter.search.trim()}%`;
                    params.push(like, like, like, like);
                }
                const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
                const [rows] = await pool().query(`SELECT l.*, a.nama_pengguna
           FROM log_audit l
           LEFT JOIN akun_pengguna a ON a.akun_pengguna_id = l.akun_pengguna_id
           ${where}
           ORDER BY l.log_audit_id DESC`, params);
                return rows.map(mapAudit);
            },
            async append(data) {
                const [res] = await pool().query(`INSERT INTO log_audit
           (akun_pengguna_id, waktu_aktivitas, aktivitas, nama_entitas, id_data_terpengaruh, nilai_sebelum, nilai_sesudah, hasil_aktivitas, keterangan)
           VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?)`, [
                    data.accountId,
                    data.action,
                    data.entityName,
                    data.affectedId,
                    data.beforeJson !== null && data.beforeJson !== undefined ? JSON.stringify(data.beforeJson) : null,
                    data.afterJson !== null && data.afterJson !== undefined ? JSON.stringify(data.afterJson) : null,
                    data.result,
                    data.note
                ]);
                return { id: res.insertId, ...data };
            }
        }
    };
}
//# sourceMappingURL=mysqlRepositories.js.map