import bcrypt from "bcryptjs";
import {
  AuditLog,
  ClassRoom,
  CorrectionStatus,
  DayName,
  Employee,
  LessonSession,
  Subject,
  TeacherSubjectAssignment
} from "../../types/domain";
import { getDateOffsetIsoWib, getDayNameFromIsoDate, getTodayIsoWib } from "../../utils/time";

export interface MockUserRow {
  id: number;
  pegawaiId: number | null;
  username: string;
  passwordHash: string;
  role: "kepala" | "guru" | "operator";
  status: "aktif" | "nonaktif";
  loginTerakhir: string | null;
  createdAt: string;
}

export interface MockScheduleRow {
  id: number;
  employeeId: number;
  subjectId: number;
  classId: number;
  day: DayName;
  startTime: string;
  endTime: string;
  status: "aktif" | "nonaktif";
}

export interface MockAttendanceRow {
  id: number;
  sessionId: number;
  checkInDateTime: string;
  metodePresensi: "mandiri";
  note: string;
}

export interface MockMaterialRow {
  id: number;
  sessionId: number;
  uploadedByAccountId: number;
  summary: string;
  fileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  submittedDateTime: string;
}

export interface MockMaterialRevisionRow {
  id: number;
  materialId: number;
  changedByAccountId: number;
  previousSummary: string;
  previousFileName: string;
  previousFilePath: string;
  changedAt: string;
  changeNote: string;
}

export interface MockCorrectionRow {
  id: number;
  attendanceId: number;
  requesterAccountId: number;
  reason: string;
  proposedCheckInDateTime: string | null;
  status: CorrectionStatus;
  reviewerAccountId: number | null;
  reviewNote: string;
  requestedAt: string;
  reviewedAt: string | null;
}

export interface MockDbSnapshot {
  nextId: number;
  employees: Employee[];
  users: MockUserRow[];
  classes: ClassRoom[];
  subjects: Subject[];
  assignments: TeacherSubjectAssignment[];
  schedules: MockScheduleRow[];
  sessions: LessonSession[];
  attendances: MockAttendanceRow[];
  materials: MockMaterialRow[];
  materialRevisions: MockMaterialRevisionRow[];
  corrections: MockCorrectionRow[];
  auditLogs: AuditLog[];
}

export function createSeedData(): MockDbSnapshot {
  const today = getTodayIsoWib();
  const yesterday = getDateOffsetIsoWib(-1);
  const todayDay = getDayNameFromIsoDate(today);
  const yesterdayDay = getDayNameFromIsoDate(yesterday);

  const hashKepala = bcrypt.hashSync("kepala123", 10);
  const hashGuru = bcrypt.hashSync("guru123", 10);
  const hashOperator = bcrypt.hashSync("operator123", 10);

  return {
    nextId: 1000,
    employees: [
      { id: 1, nomorInduk: "197405122000032001", name: "Hj. Romlah, M.Pd.I", jenisPegawai: "staf" },
      { id: 2, nomorInduk: "198602152010012014", name: "Ibu Siti Aminah, S.Pd.", jenisPegawai: "guru" },
      { id: 3, nomorInduk: "198309082009011007", name: "Bapak Ahmad Fauzi, S.Pd.", jenisPegawai: "guru" },
      { id: 4, nomorInduk: "199004222015022009", name: "Ibu Nurhayati, S.Pd.I", jenisPegawai: "guru" },
      { id: 5, nomorInduk: "198811102014031004", name: "Bapak Hendra Wijaya, S.Pd.", jenisPegawai: "guru" },
      { id: 6, nomorInduk: "199507032020121011", name: "Bimo Naufal", jenisPegawai: "staf" }
    ],
    users: [
      { id: 1, pegawaiId: 1, username: "kepala", passwordHash: hashKepala, role: "kepala", status: "aktif", loginTerakhir: `${today} 07:10:00`, createdAt: `${yesterday} 07:00:00` },
      { id: 2, pegawaiId: 2, username: "guru", passwordHash: hashGuru, role: "guru", status: "aktif", loginTerakhir: `${today} 06:55:00`, createdAt: `${yesterday} 07:00:00` },
      { id: 3, pegawaiId: 3, username: "guru.ahmad", passwordHash: hashGuru, role: "guru", status: "aktif", loginTerakhir: `${today} 08:40:00`, createdAt: `${yesterday} 07:00:00` },
      { id: 4, pegawaiId: 4, username: "guru.nur", passwordHash: hashGuru, role: "guru", status: "aktif", loginTerakhir: null, createdAt: `${yesterday} 07:00:00` },
      { id: 5, pegawaiId: 6, username: "operator", passwordHash: hashOperator, role: "operator", status: "aktif", loginTerakhir: `${today} 08:00:00`, createdAt: `${yesterday} 07:00:00` }
    ],
    classes: [
      { id: 1, name: "1A", grade: 1 },
      { id: 2, name: "2B", grade: 2 },
      { id: 3, name: "3A", grade: 3 },
      { id: 4, name: "4A", grade: 4 }
    ],
    subjects: [
      { id: 1, name: "Matematika" },
      { id: 2, name: "Bahasa Indonesia" },
      { id: 3, name: "Ilmu Pengetahuan Alam" },
      { id: 4, name: "Pendidikan Agama Islam" },
      { id: 5, name: "Bahasa Arab" },
      { id: 6, name: "Pendidikan Jasmani" }
    ],
    assignments: [
      { employeeId: 2, employeeName: "Ibu Siti Aminah, S.Pd.", subjectId: 1, subjectName: "Matematika", assignedDate: yesterday },
      { employeeId: 2, employeeName: "Ibu Siti Aminah, S.Pd.", subjectId: 4, subjectName: "Pendidikan Agama Islam", assignedDate: yesterday },
      { employeeId: 3, employeeName: "Bapak Ahmad Fauzi, S.Pd.", subjectId: 2, subjectName: "Bahasa Indonesia", assignedDate: yesterday },
      { employeeId: 4, employeeName: "Ibu Nurhayati, S.Pd.I", subjectId: 3, subjectName: "Ilmu Pengetahuan Alam", assignedDate: yesterday },
      { employeeId: 5, employeeName: "Bapak Hendra Wijaya, S.Pd.", subjectId: 6, subjectName: "Pendidikan Jasmani", assignedDate: yesterday }
    ],
    schedules: [
      { id: 1, employeeId: 2, subjectId: 1, classId: 1, day: todayDay, startTime: "07:00", endTime: "08:30", status: "aktif" },
      { id: 2, employeeId: 2, subjectId: 4, classId: 1, day: todayDay, startTime: "08:45", endTime: "10:15", status: "aktif" },
      { id: 3, employeeId: 3, subjectId: 2, classId: 2, day: todayDay, startTime: "08:30", endTime: "10:00", status: "aktif" },
      { id: 4, employeeId: 4, subjectId: 3, classId: 3, day: todayDay, startTime: "10:15", endTime: "11:45", status: "aktif" },
      { id: 5, employeeId: 5, subjectId: 6, classId: 4, day: yesterdayDay, startTime: "07:00", endTime: "08:30", status: "aktif" }
    ],
    sessions: [
      { id: 1, scheduleId: 1, date: today, employeeId: 2, subjectId: 1, classId: 1, startTime: "07:00", endTime: "08:30", status: "selesai" },
      { id: 2, scheduleId: 2, date: today, employeeId: 2, subjectId: 4, classId: 1, startTime: "08:45", endTime: "10:15", status: "terjadwal" },
      { id: 3, scheduleId: 3, date: today, employeeId: 3, subjectId: 2, classId: 2, startTime: "08:30", endTime: "10:00", status: "berlangsung" },
      { id: 4, scheduleId: 4, date: today, employeeId: 4, subjectId: 3, classId: 3, startTime: "10:15", endTime: "11:45", status: "terjadwal" },
      { id: 5, scheduleId: 1, date: yesterday, employeeId: 2, subjectId: 1, classId: 1, startTime: "07:00", endTime: "08:30", status: "selesai" },
      { id: 6, scheduleId: 3, date: yesterday, employeeId: 3, subjectId: 2, classId: 2, startTime: "08:30", endTime: "10:00", status: "selesai" }
    ],
    attendances: [
      { id: 1, sessionId: 1, checkInDateTime: `${today} 06:58:00`, metodePresensi: "mandiri", note: "Tepat waktu di kelas 1A." },
      { id: 2, sessionId: 3, checkInDateTime: `${today} 08:42:00`, metodePresensi: "mandiri", note: "Rapat singkat sebelum masuk kelas." },
      { id: 3, sessionId: 5, checkInDateTime: `${yesterday} 07:00:00`, metodePresensi: "mandiri", note: "" },
      { id: 4, sessionId: 6, checkInDateTime: `${yesterday} 08:35:00`, metodePresensi: "mandiri", note: "" }
    ],
    materials: [
      {
        id: 1,
        sessionId: 1,
        uploadedByAccountId: 2,
        summary: "Penjumlahan & Pengurangan Bilangan Cacah: latihan soal dua angka dengan benda konkret di kelas.",
        fileName: "Materi-MTK-1A-Pertemuan4.pdf",
        storedFileName: "",
        filePath: "",
        mimeType: "application/pdf",
        fileSize: 842100,
        submittedDateTime: `${today} 08:40:00`
      },
      {
        id: 2,
        sessionId: 3,
        uploadedByAccountId: 3,
        summary: "Membaca Nyaring Teks Deskripsi: siswa berlatih membaca kalimat sederhana dengan intonasi tepat.",
        fileName: "Rangkuman-BIN-2B.docx",
        storedFileName: "",
        filePath: "",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileSize: 215400,
        submittedDateTime: `${today} 10:28:00`
      },
      {
        id: 3,
        sessionId: 5,
        uploadedByAccountId: 2,
        summary: "Pengenalan Nilai Tempat Puluhan: menentukan puluhan dan satuan pada bilangan 10–99.",
        fileName: "Slide-Nilai-Tempat.pptx",
        storedFileName: "",
        filePath: "",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        fileSize: 1542300,
        submittedDateTime: `${yesterday} 08:45:00`
      }
    ],
    materialRevisions: [
      {
        id: 1,
        materialId: 1,
        changedByAccountId: 2,
        previousSummary: "Penjumlahan bilangan cacah 1–20 (draf awal).",
        previousFileName: "Draf-MTK-1A.pdf",
        previousFilePath: "",
        changedAt: `${today} 08:40:00`,
        changeNote: "Menambahkan latihan pengurangan dua angka."
      }
    ],
    corrections: [
      {
        id: 1,
        attendanceId: 2,
        requesterAccountId: 3,
        reason: "Sudah berada di kelas pukul 08:30, namun sinyal ponsel sempat terputus saat menekan presensi.",
        proposedCheckInDateTime: `${today} 08:30:00`,
        status: "menunggu",
        reviewerAccountId: null,
        reviewNote: "",
        requestedAt: `${today} 08:50:00`,
        reviewedAt: null
      }
    ],
    auditLogs: [
      {
        id: 1,
        accountId: 2,
        timestamp: `${today} 06:58`,
        username: "guru",
        action: "Mencatat presensi",
        entityName: "presensi_guru",
        affectedId: "1",
        beforeJson: null,
        afterJson: { sesi_id: 1, waktu_presensi: `${today} 06:58:00` },
        result: "berhasil",
        note: "1A · Matematika"
      },
      {
        id: 2,
        accountId: 5,
        timestamp: `${today} 08:05`,
        username: "operator",
        action: "Memperbarui jadwal",
        entityName: "jadwal_pelajaran",
        affectedId: "1",
        beforeJson: null,
        afterJson: { jam_mulai: "07:00", jam_selesai: "08:30" },
        result: "berhasil",
        note: "Jadwal kelas 1A"
      },
      {
        id: 3,
        accountId: 2,
        timestamp: `${today} 08:40`,
        username: "guru",
        action: "Mengunggah materi",
        entityName: "materi_pembelajaran",
        affectedId: "1",
        beforeJson: null,
        afterJson: { nama_file_asli: "Materi-MTK-1A-Pertemuan4.pdf" },
        result: "berhasil",
        note: "1A · Matematika"
      }
    ]
  };
}
