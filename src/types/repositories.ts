import {
  Attendance,
  AttendanceCorrection,
  AuditLog,
  ClassRoom,
  CorrectionStatus,
  Employee,
  LessonSession,
  Material,
  MaterialRevision,
  Schedule,
  Subject,
  TeacherSubjectAssignment,
  User
} from "./domain";

export interface CrudRepository<T extends { id: number }, CreateInput = Omit<T, "id">, UpdateInput = Partial<CreateInput>> {
  findAll(): Promise<T[]>;
  findById(id: number): Promise<T | null>;
  create(data: CreateInput): Promise<T>;
  update(id: number, data: UpdateInput): Promise<T | null>;
  delete(id: number): Promise<boolean>;
}

export interface CreateUserInput {
  pegawaiId: number | null;
  username: string;
  passwordHash: string;
  role: User["role"];
  status: User["status"];
}

export interface UpdateUserInput {
  pegawaiId?: number | null;
  username?: string;
  passwordHash?: string;
  role?: User["role"];
  status?: User["status"];
}

export interface UserRepository extends CrudRepository<User, CreateUserInput, UpdateUserInput> {
  findByUsername(username: string): Promise<User | null>;
  findByPegawaiId(pegawaiId: number): Promise<User | null>;
  touchLastLogin(id: number): Promise<void>;
}

export interface CreateScheduleInput {
  employeeId: number;
  subjectId: number;
  classId: number;
  day: Schedule["day"];
  startTime: string;
  endTime: string;
  status: Schedule["status"];
}

export interface UpdateScheduleInput extends Partial<CreateScheduleInput> {}

export interface AssignmentRepository {
  findAll(): Promise<TeacherSubjectAssignment[]>;
  assign(employeeId: number, subjectId: number, assignedDate?: string | null): Promise<TeacherSubjectAssignment>;
  remove(employeeId: number, subjectId: number): Promise<boolean>;
}

export interface AttendanceFilter {
  date?: string;
  className?: string;
  status?: string;
  employeeId?: number;
  search?: string;
}

export interface MaterialFilter {
  date?: string;
  className?: string;
  status?: string;
  employeeId?: number;
  search?: string;
}

export interface CorrectionFilter {
  status?: CorrectionStatus | string;
  requesterAccountId?: number;
  employeeId?: number;
}

export interface AuditFilter {
  date?: string;
  result?: string;
  search?: string;
}

export interface CheckInInput {
  scheduleId: number;
  date: string;
  checkInDateTime: string;
  note: string;
}

export interface UpsertMaterialInput {
  scheduleId: number;
  date: string;
  uploadedByAccountId: number;
  summary: string;
  fileName: string;
  storedFileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  submittedDateTime: string;
  changeNote: string;
}

export interface CreateCorrectionInput {
  attendanceId: number;
  requesterAccountId: number;
  reason: string;
  proposedCheckInDateTime: string | null;
}

export interface ReviewCorrectionInput {
  status: "disetujui" | "ditolak";
  reviewerAccountId: number;
  reviewNote: string;
}

export interface AttendanceRepository {
  ensureSessionsForDate(date: string): Promise<void>;
  findSessionByScheduleAndDate(scheduleId: number, date: string): Promise<LessonSession | null>;
  findAll(filter?: AttendanceFilter): Promise<Attendance[]>;
  findById(id: number): Promise<Attendance | null>;
  findByScheduleAndDate(scheduleId: number, date: string): Promise<Attendance | null>;
  recordCheckIn(input: CheckInInput): Promise<Attendance>;
}

export interface MaterialRepository {
  ensureSessionsForDate(date: string): Promise<void>;
  findAll(filter?: MaterialFilter): Promise<Material[]>;
  findById(id: number): Promise<Material | null>;
  findByScheduleAndDate(scheduleId: number, date: string): Promise<Material | null>;
  findRevisions(materialId: number): Promise<MaterialRevision[]>;
  upsert(input: UpsertMaterialInput): Promise<Material>;
}

export interface CorrectionRepository {
  findAll(filter?: CorrectionFilter): Promise<AttendanceCorrection[]>;
  findById(id: number): Promise<AttendanceCorrection | null>;
  create(input: CreateCorrectionInput): Promise<AttendanceCorrection>;
  review(id: number, input: ReviewCorrectionInput): Promise<AttendanceCorrection | null>;
}

/**
 * Audit log bersifat append-only (tidak boleh ada method update atau delete).
 */
export interface AuditRepository {
  findAll(filter?: AuditFilter): Promise<AuditLog[]>;
  append(data: Omit<AuditLog, "id">): Promise<AuditLog>;
}

export interface Repositories {
  driver: "mock" | "mysql";
  employees: CrudRepository<Employee>;
  users: UserRepository;
  classes: CrudRepository<ClassRoom>;
  subjects: CrudRepository<Subject>;
  assignments: AssignmentRepository;
  schedules: CrudRepository<Schedule, CreateScheduleInput, UpdateScheduleInput>;
  attendances: AttendanceRepository;
  materials: MaterialRepository;
  corrections: CorrectionRepository;
  auditLogs: AuditRepository;
}
