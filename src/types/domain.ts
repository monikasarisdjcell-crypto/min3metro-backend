export type UserRole = "kepala" | "guru" | "operator";
export type DbAccountRole = "kepala_sekolah" | "guru" | "operator";
export type LowerStatus = "aktif" | "nonaktif";
export type EmployeeKind = "guru" | "staf";
export type DayName = "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu" | "Minggu";

export type SessionStatus = "terjadwal" | "berlangsung" | "selesai" | "dibatalkan";
export type AttendanceStatus = "Hadir" | "Terlambat" | "Belum presensi";
export type MaterialStatus = "Tepat waktu" | "Terlambat" | "Belum diunggah";
export type CorrectionStatus = "menunggu" | "disetujui" | "ditolak";
export type AuditResult = "berhasil" | "gagal";

export const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  kepala: "Kepala Sekolah",
  guru: "Guru",
  operator: "Operator"
};

export interface Employee {
  id: number;
  nomorInduk: string | null;
  name: string;
  jenisPegawai: EmployeeKind;
  createdAt?: string;
  updatedAt?: string;
}

export interface User {
  id: number;
  pegawaiId: number | null;
  pegawaiName: string | null;
  username: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  roleName: string;
  status: LowerStatus;
  loginTerakhir: string | null;
  createdAt?: string;
}

export interface PublicUser {
  id: number;
  pegawaiId: number | null;
  pegawaiName: string | null;
  username: string;
  name: string;
  role: UserRole;
  roleName: string;
  status: LowerStatus;
  loginTerakhir: string | null;
}

export interface ClassRoom {
  id: number;
  name: string;
  grade: number;
}

export interface Subject {
  id: number;
  name: string;
}

export interface TeacherSubjectAssignment {
  employeeId: number;
  employeeName: string;
  subjectId: number;
  subjectName: string;
  assignedDate: string | null;
}

export interface Schedule {
  id: number;
  employeeId: number;
  subjectId: number;
  classId: number;
  day: DayName;
  startTime: string;
  endTime: string;
  status: LowerStatus;
  teacher: string;
  teacherUsername: string | null;
  subject: string;
  className: string;
}

export interface LessonSession {
  id: number;
  scheduleId: number;
  date: string;
  employeeId: number;
  subjectId: number;
  classId: number;
  startTime: string;
  endTime: string;
  status: SessionStatus;
}

export interface Attendance {
  id: number; // 0 jika sesi belum memiliki baris di presensi_guru
  sessionId: number;
  scheduleId: number;
  date: string;
  classId: number;
  className: string;
  subjectId: number;
  subject: string;
  employeeId: number;
  teacher: string;
  teacherUsername: string | null;
  startTime: string;
  endTime: string;
  checkInTime: string;
  checkInDateTime: string | null;
  metodePresensi: "mandiri";
  note: string;
  status: AttendanceStatus;
  lateMinutes: number;
}

export interface Material {
  id: number; // 0 jika sesi belum memiliki baris di materi_pembelajaran
  sessionId: number;
  scheduleId: number;
  uploadedByAccountId: number | null;
  date: string;
  classId: number;
  className: string;
  subjectId: number;
  subject: string;
  employeeId: number;
  teacher: string;
  teacherUsername: string | null;
  summary: string;
  fileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  submittedAt: string;
  submittedDateTime: string | null;
  deadlineAt: string;
  status: MaterialStatus;
  revisionCount: number;
}

export interface MaterialRevision {
  id: number;
  materialId: number;
  changedByAccountId: number;
  changedByUsername: string;
  previousSummary: string;
  previousFileName: string;
  previousFilePath: string;
  changedAt: string;
  changeNote: string;
}

export interface AttendanceCorrection {
  id: number;
  attendanceId: number;
  sessionId: number;
  scheduleId: number;
  date: string;
  className: string;
  subject: string;
  teacher: string;
  employeeId: number;
  requesterAccountId: number;
  requesterUsername: string;
  reason: string;
  currentCheckInDateTime: string;
  proposedCheckInDateTime: string | null;
  status: CorrectionStatus;
  reviewerAccountId: number | null;
  reviewerUsername: string | null;
  reviewNote: string;
  requestedAt: string;
  reviewedAt: string | null;
}

export interface AuditLog {
  id: number;
  accountId: number | null;
  timestamp: string;
  username: string;
  action: string;
  entityName: string | null;
  affectedId: string | null;
  beforeJson: unknown;
  afterJson: unknown;
  result: AuditResult;
  note: string | null;
}

export interface JwtUserPayload {
  id: number;
  pegawaiId: number | null;
  username: string;
  name: string;
  role: UserRole;
  roleName: string;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    pegawaiId: user.pegawaiId,
    pegawaiName: user.pegawaiName,
    username: user.username,
    name: user.name,
    role: user.role,
    roleName: user.roleName,
    status: user.status,
    loginTerakhir: user.loginTerakhir
  };
}
