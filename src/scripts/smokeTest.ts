import assert from "assert";
import fs from "fs/promises";
import { buildApp } from "../app";
import { createMockRepositories } from "../repositories/mock/mockRepositories";
import { resolveSafeUploadPath } from "../utils/upload";

async function runSmokeTests(): Promise<void> {
  const repos = createMockRepositories({ persist: false });
  const app = await buildApp({ repositories: repos, logger: false });

  try {
    // 1. Health check
    const health = await app.inject({ method: "GET", url: "/api/health" });
    assert.strictEqual(health.statusCode, 200, "Health check harus 200");
    assert.strictEqual(health.json().data.dbDriver, "mock");
    console.log("PASS 1. GET /api/health");

    // 2. Protected route tanpa token -> 401
    const unauth = await app.inject({ method: "GET", url: "/api/dashboard/principal" });
    assert.strictEqual(unauth.statusCode, 401);
    console.log("PASS 2. Auth guard (401 tanpa JWT)");

    // 3. Login 3 peran
    const login = async (username: string, password: string) => {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { username, password }
      });
      assert.strictEqual(res.statusCode, 200, `Login ${username} harus 200`);
      return res.json().data.token as string;
    };

    const kepalaToken = await login("kepala", "kepala123");
    const guruToken = await login("guru", "guru123");
    const operatorToken = await login("operator", "operator123");
    console.log("PASS 3. Login kepala, guru, operator (JWT + bcryptjs + login_terakhir)");

    // 4. RBAC guard
    const rbac1 = await app.inject({
      method: "GET",
      url: "/api/dashboard/principal",
      headers: { authorization: `Bearer ${guruToken}` }
    });
    assert.strictEqual(rbac1.statusCode, 403);
    console.log("PASS 4. RBAC guard (403 untuk peran tidak berwenang)");

    // 5. Dashboard Kepala konsisten
    const pDash = await app.inject({
      method: "GET",
      url: "/api/dashboard/principal",
      headers: { authorization: `Bearer ${kepalaToken}` }
    });
    assert.strictEqual(pDash.statusCode, 200);
    const attSum = pDash.json().data.attendanceSummary;
    assert.strictEqual(attSum.hadir + attSum.terlambat + attSum.belumPresensi, attSum.total);
    console.log("PASS 5. Dashboard Kepala Sekolah dinamis & konsisten");

    // 6. CRUD Mapel + Penugasan Guru–Mapel + FK RESTRICT check
    const createSubj = await app.inject({
      method: "POST",
      url: "/api/subjects",
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { name: "Sejarah Kebudayaan Islam" }
    });
    assert.strictEqual(createSubj.statusCode, 201);
    const subjectId = createSubj.json().data.id as number;

    // Buat jadwal otomatis INSERT IGNORE ke pegawai_mata_pelajaran
    const createSched = await app.inject({
      method: "POST",
      url: "/api/schedules",
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: {
        employeeId: 2,
        subjectId,
        classId: 1,
        day: "Sabtu",
        startTime: "07:00",
        endTime: "08:30",
        status: "aktif"
      }
    });
    assert.strictEqual(createSched.statusCode, 201);
    const schedId = createSched.json().data.id as number;

    // Pastikan penugasan otomatis terdaftar
    const assignmentsRes = await app.inject({
      method: "GET",
      url: "/api/assignments",
      headers: { authorization: `Bearer ${operatorToken}` }
    });
    assert.ok(
      assignmentsRes.json().data.some((a: { employeeId: number; subjectId: number }) => a.employeeId === 2 && a.subjectId === subjectId),
      "Penugasan guru-mapel harus dibuat otomatis"
    );

    // Hapus mapel yang masih terpakai jadwal harus 409 Conflict
    const restrictDel = await app.inject({
      method: "DELETE",
      url: `/api/subjects/${subjectId}`,
      headers: { authorization: `Bearer ${operatorToken}` }
    });
    assert.strictEqual(restrictDel.statusCode, 409);

    // Hapus jadwal -> hapus penugasan -> hapus mapel
    assert.strictEqual((await app.inject({ method: "DELETE", url: `/api/schedules/${schedId}`, headers: { authorization: `Bearer ${operatorToken}` } })).statusCode, 200);
    assert.strictEqual((await app.inject({ method: "DELETE", url: `/api/assignments/2/${subjectId}`, headers: { authorization: `Bearer ${operatorToken}` } })).statusCode, 200);
    assert.strictEqual((await app.inject({ method: "DELETE", url: `/api/subjects/${subjectId}`, headers: { authorization: `Bearer ${operatorToken}` } })).statusCode, 200);
    console.log("PASS 6. CRUD + auto pegawai_mata_pelajaran + FK RESTRICT (409)");

    // 7. Presensi Guru + proteksi presensi ganda (409)
    const checkIn = await app.inject({
      method: "POST",
      url: "/api/attendances/check-in",
      headers: { authorization: `Bearer ${guruToken}` },
      payload: { scheduleId: 2, note: "Sudah di kelas 1A." }
    });
    assert.strictEqual(checkIn.statusCode, 201);
    const attId = checkIn.json().data.id as number;

    const dupCheckIn = await app.inject({
      method: "POST",
      url: "/api/attendances/check-in",
      headers: { authorization: `Bearer ${guruToken}` },
      payload: { scheduleId: 2 }
    });
    assert.strictEqual(dupCheckIn.statusCode, 409);
    console.log("PASS 7. Presensi guru (sesi_pelajaran -> presensi_guru) + 409 duplikat");

    // 8. Koreksi Presensi (Guru ajukan -> Kepala setujui -> jam presensi diperbarui)
    const corrCreate = await app.inject({
      method: "POST",
      url: "/api/attendance-corrections",
      headers: { authorization: `Bearer ${guruToken}` },
      payload: { attendanceId: attId, reason: "Gangguan jaringan saat menekan tombol presensi.", proposedTime: "08:44" }
    });
    assert.strictEqual(corrCreate.statusCode, 201);
    const corrId = corrCreate.json().data.id as number;

    const corrReview = await app.inject({
      method: "POST",
      url: `/api/attendance-corrections/${corrId}/review`,
      headers: { authorization: `Bearer ${kepalaToken}` },
      payload: { status: "disetujui", reviewNote: "Terverifikasi oleh guru piket." }
    });
    assert.strictEqual(corrReview.statusCode, 200);
    assert.strictEqual(corrReview.json().data.status, "disetujui");
    console.log("PASS 8. Koreksi presensi (ajukan -> setujui)");

    // 9. Upload multipart materi + auto riwayat_materi saat diperbarui + download
    const boundary = "----Min3MetroBoundary";
    const makeMultipart = (summary: string, changeNote: string, fileName: string, content: string, contentType: string) =>
      Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="scheduleId"\r\n\r\n2\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="summary"\r\n\r\n${summary}\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="changeNote"\r\n\r\n${changeNote}\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
        `Content-Type: ${contentType}\r\n\r\n${content}\r\n` +
        `--${boundary}--\r\n`
      );

    const badUpload = await app.inject({
      method: "POST",
      url: "/api/materials",
      headers: { authorization: `Bearer ${guruToken}`, "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: makeMultipart("Test", "", "virus.exe", "bad", "application/octet-stream")
    });
    assert.strictEqual(badUpload.statusCode, 400);

    const v1 = await app.inject({
      method: "POST",
      url: "/api/materials",
      headers: { authorization: `Bearer ${guruToken}`, "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: makeMultipart("Materi versi 1", "", "modul-v1.pdf", "%PDF-1.4 v1", "application/pdf")
    });
    assert.strictEqual(v1.statusCode, 201);
    const matId = v1.json().data.id as number;
    const storedV1 = v1.json().data.storedFileName as string;

    const v2 = await app.inject({
      method: "POST",
      url: "/api/materials",
      headers: { authorization: `Bearer ${guruToken}`, "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: makeMultipart("Materi versi 2 (revisi)", "Menambahkan contoh soal", "modul-v2.pdf", "%PDF-1.4 v2", "application/pdf")
    });
    assert.strictEqual(v2.statusCode, 201);
    const storedV2 = v2.json().data.storedFileName as string;
    assert.strictEqual(v2.json().data.revisionCount, 1);

    const revRes = await app.inject({
      method: "GET",
      url: `/api/materials/${matId}/revisions`,
      headers: { authorization: `Bearer ${kepalaToken}` }
    });
    assert.strictEqual(revRes.statusCode, 200);
    assert.strictEqual(revRes.json().data[0].previousFileName, "modul-v1.pdf");

    const download = await app.inject({
      method: "GET",
      url: `/api/materials/${matId}/download`,
      headers: { authorization: `Bearer ${guruToken}` }
    });
    assert.strictEqual(download.statusCode, 200);
    assert.strictEqual(download.body, "%PDF-1.4 v2");

    await fs.unlink(resolveSafeUploadPath(storedV1)).catch(() => {});
    await fs.unlink(resolveSafeUploadPath(storedV2)).catch(() => {});
    console.log("PASS 9. Upload materi multipart + auto riwayat_materi + download aman");

    // 10. Audit log JSON & read-only + Ekspor CSV
    const auditGet = await app.inject({
      method: "GET",
      url: "/api/audit-logs",
      headers: { authorization: `Bearer ${operatorToken}` }
    });
    assert.strictEqual(auditGet.statusCode, 200);
    const auditDel = await app.inject({
      method: "DELETE",
      url: "/api/audit-logs/1",
      headers: { authorization: `Bearer ${operatorToken}` }
    });
    assert.strictEqual(auditDel.statusCode, 404);

    const csvRes = await app.inject({
      method: "GET",
      url: "/api/attendances/export",
      headers: { authorization: `Bearer ${kepalaToken}` }
    });
    assert.strictEqual(csvRes.statusCode, 200);
    console.log("PASS 10. Audit log read-only + ekspor CSV");

    console.log("\nALL 10 SMOKE TESTS PASSED!");
  } finally {
    await app.close();
  }
}

runSmokeTests().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
