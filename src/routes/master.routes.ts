import bcrypt from "bcryptjs";
import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth, requireRole } from "../middlewares/auth";
import { AuditService } from "../services/auditService";
import { toPublicUser } from "../types/domain";
import { Repositories } from "../types/repositories";
import { AppError } from "../utils/errors";
import { parseTimeToMinutes } from "../utils/time";

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

const employeeSchema = z.object({
  nomorInduk: z.string().trim().max(50).nullable().optional().transform((v) => (v && v.length > 0 ? v : null)),
  name: z.string().trim().min(2).max(150),
  jenisPegawai: z.enum(["guru", "staf"])
});

const classSchema = z.object({
  name: z.string().trim().min(1).max(50),
  grade: z.coerce.number().int().min(1).max(6)
});

const subjectSchema = z.object({
  name: z.string().trim().min(2).max(120)
});

const assignmentSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()
});

const scheduleSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  classId: z.coerce.number().int().positive(),
  day: z.enum(["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam harus HH:MM"),
  status: z.enum(["aktif", "nonaktif"]).default("aktif")
});

const createUserSchema = z.object({
  pegawaiId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable()
  ),
  username: z.string().trim().min(3).max(80),
  role: z.enum(["kepala", "guru", "operator"]),
  password: z.string().min(6, "Password minimal 6 karakter."),
  status: z.enum(["aktif", "nonaktif"]).default("aktif")
});

const updateUserSchema = z.object({
  pegawaiId: z.preprocess(
    (v) => (v === undefined ? undefined : v === "" || v === null ? null : Number(v)),
    z.number().int().positive().nullable().optional()
  ),
  username: z.string().trim().min(3).max(80).optional(),
  role: z.enum(["kepala", "guru", "operator"]).optional(),
  password: z.string().min(6).optional().or(z.literal("")),
  status: z.enum(["aktif", "nonaktif"]).optional()
});

export function registerMasterRoutes(
  app: FastifyInstance,
  repos: Repositories,
  auditService: AuditService
): void {
  const operatorOnly = [requireRole("operator")];

  // --- PEGAWAI (`pegawai`) ---
  app.get("/api/employees", { preHandler: [requireRole("operator", "kepala")] }, async () => {
    return { success: true, data: await repos.employees.findAll() };
  });

  app.post("/api/employees", { preHandler: operatorOnly }, async (request, reply) => {
    const body = employeeSchema.parse(request.body);
    const created = await repos.employees.create({
      nomorInduk: body.nomorInduk ?? null,
      name: body.name,
      jenisPegawai: body.jenisPegawai
    });
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menambahkan pegawai",
      entityName: "pegawai",
      affectedId: created.id,
      afterJson: created,
      note: created.name
    });
    return reply.status(201).send({ success: true, data: created });
  });

  app.put("/api/employees/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.employees.findById(id);
    if (!existing) throw AppError.notFound("Pegawai tidak ditemukan.");
    const body = employeeSchema.partial().parse(request.body);
    const updated = await repos.employees.update(id, body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Memperbarui pegawai",
      entityName: "pegawai",
      affectedId: id,
      beforeJson: existing,
      afterJson: updated,
      note: updated!.name
    });
    return { success: true, data: updated };
  });

  app.delete("/api/employees/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.employees.findById(id);
    if (!existing) throw AppError.notFound("Pegawai tidak ditemukan.");
    await repos.employees.delete(id);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus pegawai",
      entityName: "pegawai",
      affectedId: id,
      beforeJson: existing,
      note: existing.name
    });
    return { success: true, data: { deleted: true, id } };
  });

  // --- KELAS (`kelas`) ---
  app.get("/api/classes", { preHandler: [requireAuth] }, async () => {
    return { success: true, data: await repos.classes.findAll() };
  });

  app.post("/api/classes", { preHandler: operatorOnly }, async (request, reply) => {
    const body = classSchema.parse(request.body);
    const created = await repos.classes.create(body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menambahkan kelas",
      entityName: "kelas",
      affectedId: created.id,
      afterJson: created,
      note: `Kelas ${created.name}`
    });
    return reply.status(201).send({ success: true, data: created });
  });

  app.put("/api/classes/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.classes.findById(id);
    if (!existing) throw AppError.notFound("Kelas tidak ditemukan.");
    const body = classSchema.partial().parse(request.body);
    const updated = await repos.classes.update(id, body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Memperbarui kelas",
      entityName: "kelas",
      affectedId: id,
      beforeJson: existing,
      afterJson: updated,
      note: `Kelas ${updated!.name}`
    });
    return { success: true, data: updated };
  });

  app.delete("/api/classes/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.classes.findById(id);
    if (!existing) throw AppError.notFound("Kelas tidak ditemukan.");
    await repos.classes.delete(id);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus kelas",
      entityName: "kelas",
      affectedId: id,
      beforeJson: existing,
      note: `Kelas ${existing.name}`
    });
    return { success: true, data: { deleted: true, id } };
  });

  // --- MATA PELAJARAN (`mata_pelajaran`) ---
  app.get("/api/subjects", { preHandler: [requireAuth] }, async () => {
    return { success: true, data: await repos.subjects.findAll() };
  });

  app.post("/api/subjects", { preHandler: operatorOnly }, async (request, reply) => {
    const body = subjectSchema.parse(request.body);
    const created = await repos.subjects.create(body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menambahkan mata pelajaran",
      entityName: "mata_pelajaran",
      affectedId: created.id,
      afterJson: created,
      note: created.name
    });
    return reply.status(201).send({ success: true, data: created });
  });

  app.put("/api/subjects/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.subjects.findById(id);
    if (!existing) throw AppError.notFound("Mata pelajaran tidak ditemukan.");
    const body = subjectSchema.partial().parse(request.body);
    const updated = await repos.subjects.update(id, body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Memperbarui mata pelajaran",
      entityName: "mata_pelajaran",
      affectedId: id,
      beforeJson: existing,
      afterJson: updated,
      note: updated!.name
    });
    return { success: true, data: updated };
  });

  app.delete("/api/subjects/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.subjects.findById(id);
    if (!existing) throw AppError.notFound("Mata pelajaran tidak ditemukan.");
    await repos.subjects.delete(id);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus mata pelajaran",
      entityName: "mata_pelajaran",
      affectedId: id,
      beforeJson: existing,
      note: existing.name
    });
    return { success: true, data: { deleted: true, id } };
  });

  // --- PENUGASAN GURU - MAPEL (`pegawai_mata_pelajaran`) ---
  app.get("/api/assignments", { preHandler: [requireRole("operator", "kepala")] }, async () => {
    return { success: true, data: await repos.assignments.findAll() };
  });

  app.post("/api/assignments", { preHandler: operatorOnly }, async (request, reply) => {
    const body = assignmentSchema.parse(request.body);
    const created = await repos.assignments.assign(
      body.employeeId,
      body.subjectId,
      body.assignedDate ?? null
    );
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menetapkan guru-mapel",
      entityName: "pegawai_mata_pelajaran",
      affectedId: `${body.employeeId}:${body.subjectId}`,
      afterJson: created,
      note: `${created.employeeName} · ${created.subjectName}`
    });
    return reply.status(201).send({ success: true, data: created });
  });

  app.delete("/api/assignments/:employeeId/:subjectId", { preHandler: operatorOnly }, async (request) => {
    const params = z.object({
      employeeId: z.coerce.number().int().positive(),
      subjectId: z.coerce.number().int().positive()
    }).parse(request.params);

    const removed = await repos.assignments.remove(params.employeeId, params.subjectId);
    if (!removed) throw AppError.notFound("Penugasan guru–mapel tidak ditemukan.");

    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus penugasan guru-mapel",
      entityName: "pegawai_mata_pelajaran",
      affectedId: `${params.employeeId}:${params.subjectId}`,
      note: `Pegawai #${params.employeeId} · Mapel #${params.subjectId}`
    });
    return { success: true, data: { deleted: true } };
  });

  // --- JADWAL PELAJARAN (`jadwal_pelajaran`) ---
  app.get("/api/schedules", { preHandler: [requireAuth] }, async (request) => {
    const all = await repos.schedules.findAll();
    const data = request.user.role === "guru"
      ? all.filter((s) => s.employeeId === request.user.pegawaiId && s.status === "aktif")
      : all;
    return { success: true, data };
  });

  app.post("/api/schedules", { preHandler: operatorOnly }, async (request, reply) => {
    const body = scheduleSchema.parse(request.body);
    if (parseTimeToMinutes(body.endTime) <= parseTimeToMinutes(body.startTime)) {
      throw AppError.badRequest("Jam selesai harus lebih akhir dari jam mulai.");
    }
    const created = await repos.schedules.create(body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menambahkan jadwal",
      entityName: "jadwal_pelajaran",
      affectedId: created.id,
      afterJson: body,
      note: `${created.className} · ${created.subject} (${created.day})`
    });
    return reply.status(201).send({ success: true, data: created });
  });

  app.put("/api/schedules/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.schedules.findById(id);
    if (!existing) throw AppError.notFound("Jadwal tidak ditemukan.");

    const body = scheduleSchema.partial().parse(request.body);
    const startTime = body.startTime ?? existing.startTime;
    const endTime = body.endTime ?? existing.endTime;
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
      throw AppError.badRequest("Jam selesai harus lebih akhir dari jam mulai.");
    }

    const updated = await repos.schedules.update(id, body);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Memperbarui jadwal",
      entityName: "jadwal_pelajaran",
      affectedId: id,
      beforeJson: {
        hari: existing.day,
        jam_mulai: existing.startTime,
        jam_selesai: existing.endTime,
        status_jadwal: existing.status
      },
      afterJson: {
        hari: updated!.day,
        jam_mulai: updated!.startTime,
        jam_selesai: updated!.endTime,
        status_jadwal: updated!.status
      },
      note: `${updated!.className} · ${updated!.subject} (${updated!.day})`
    });
    return { success: true, data: updated };
  });

  app.delete("/api/schedules/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.schedules.findById(id);
    if (!existing) throw AppError.notFound("Jadwal tidak ditemukan.");
    await repos.schedules.delete(id);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus jadwal",
      entityName: "jadwal_pelajaran",
      affectedId: id,
      beforeJson: existing,
      note: `${existing.className} · ${existing.subject} (${existing.day})`
    });
    return { success: true, data: { deleted: true, id } };
  });

  // --- AKUN PENGGUNA (`akun_pengguna`, hash tidak pernah dikembalikan) ---
  app.get("/api/users", { preHandler: operatorOnly }, async () => {
    const users = await repos.users.findAll();
    return { success: true, data: users.map(toPublicUser) };
  });

  app.post("/api/users", { preHandler: operatorOnly }, async (request, reply) => {
    const body = createUserSchema.parse(request.body);
    const dup = await repos.users.findByUsername(body.username);
    if (dup) throw AppError.conflict("Username sudah digunakan akun lain.");

    if (body.pegawaiId !== null) {
      const linked = await repos.users.findByPegawaiId(body.pegawaiId);
      if (linked) throw AppError.conflict("Pegawai tersebut sudah terhubung dengan akun lain.");
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await repos.users.create({
      pegawaiId: body.pegawaiId,
      username: body.username,
      passwordHash,
      role: body.role,
      status: body.status
    });

    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menambahkan akun",
      entityName: "akun_pengguna",
      affectedId: created.id,
      afterJson: toPublicUser(created),
      note: `@${created.username}`
    });
    return reply.status(201).send({ success: true, data: toPublicUser(created) });
  });

  app.put("/api/users/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.users.findById(id);
    if (!existing) throw AppError.notFound("Akun tidak ditemukan.");

    const body = updateUserSchema.parse(request.body);
    if (body.username && body.username !== existing.username) {
      const dup = await repos.users.findByUsername(body.username);
      if (dup && dup.id !== id) throw AppError.conflict("Username sudah digunakan akun lain.");
    }
    if (body.pegawaiId !== undefined && body.pegawaiId !== null && body.pegawaiId !== existing.pegawaiId) {
      const linked = await repos.users.findByPegawaiId(body.pegawaiId);
      if (linked && linked.id !== id) throw AppError.conflict("Pegawai tersebut sudah terhubung dengan akun lain.");
    }

    const passwordHash =
      body.password && body.password.length > 0
        ? await bcrypt.hash(body.password, 10)
        : existing.passwordHash;

    const updated = await repos.users.update(id, {
      ...(body.pegawaiId !== undefined ? { pegawaiId: body.pegawaiId } : {}),
      ...(body.username !== undefined ? { username: body.username } : {}),
      ...(body.role !== undefined ? { role: body.role } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      passwordHash
    });

    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Memperbarui akun",
      entityName: "akun_pengguna",
      affectedId: id,
      beforeJson: toPublicUser(existing),
      afterJson: toPublicUser(updated!),
      note: `@${updated!.username}`
    });
    return { success: true, data: toPublicUser(updated!) };
  });

  app.delete("/api/users/:id", { preHandler: operatorOnly }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const existing = await repos.users.findById(id);
    if (!existing) throw AppError.notFound("Akun tidak ditemukan.");
    if (existing.username === request.user.username) {
      throw AppError.badRequest("Anda tidak dapat menghapus akun yang sedang digunakan.");
    }

    await repos.users.delete(id);
    await auditService.log({
      accountId: request.user.id,
      username: request.user.username,
      action: "Menghapus akun",
      entityName: "akun_pengguna",
      affectedId: id,
      beforeJson: toPublicUser(existing),
      note: `@${existing.username}`
    });
    return { success: true, data: { deleted: true, id } };
  });
}
