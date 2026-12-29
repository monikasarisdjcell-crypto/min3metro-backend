# Backend MIN 3 Metro (Fastify + TypeScript + mysql2)

REST API untuk Sistem Monitoring Kehadiran Guru & Materi Pembelajaran **MIN 3 Metro**, dibangun dengan **Fastify**, **TypeScript strict mode**, validasi runtime **Zod**, autentikasi **JWT + bcryptjs**, unggah berkas **@fastify/multipart**, dan **Repository Pattern** (`mock` / `mysql`).

> **Catatan upload pada Fastify:** Pada ekosistem Fastify, padanan resmi `multer` (Express) adalah `@fastify/multipart`. Fitur validasi ekstensi, batas ukuran 5 MB, penamaan UUID acak, dan perlindungan *path traversal* saat download sudah diterapkan penuh.

---

## Arsitektur Repository Pattern

```text
backend/
├── src/
│   ├── config/          # Validasi .env (Zod) & pool MySQL lazy-init
│   ├── middlewares/     # JWT auth, RBAC role guard, global error handler
│   ├── repositories/
│   │   ├── index.ts     # Switch driver otomatis: DB_DRIVER=mock | mysql
│   │   ├── mock/        # Adapter sementara (JSON lokal) selama XAMPP belum pulih
│   │   └── mysql/       # Adapter mysql2/promise + schema.reference.sql
│   ├── routes/          # Endpoint REST API (/api/...)
│   ├── services/        # Logika bisnis (late minutes, batas 20 mnt, audit log)
│   ├── types/           # Kontrak TypeScript & interface Repository
│   └── utils/           # Error, waktu WIB, CSV aman, helper upload
├── uploads/             # Penyimpanan fisik berkas materi
└── data/                # Penyimpanan sementara mock-db.json
```

---

## Menjalankan Secara Lokal (Mode Sementara `DB_DRIVER=mock`)

```powershell
cd "d:\CAPSTONE PROJECT\backend"
copy .env.example .env
npm ci
npm run build
npm run start
```

Untuk mode development dengan auto-reload:
```powershell
npm run dev
```

Untuk menjalankan pengujian otomatis 10 alur utama (tanpa butuh XAMPP/MySQL):
```powershell
npm run build
npm run smoke
```

### Deploy Produksi (Wajib `npm ci`)
Selalu gunakan `package-lock.json` agar versi dependensi terkunci:
```powershell
npm ci --omit=dev
npm run start
```
*(Jalankan `npm run typecheck` dan `npm run build` di tahap CI/build sebelum menyalin `dist/`.)*

---

## Akun Uji Coba (Mode `mock`)
| Peran | Username | Password |
| :--- | :--- | :--- |
| Kepala Sekolah | `kepala` | `kepala123` |
| Guru | `guru` | `guru123` |
| Operator | `operator` | `operator123` |

---

## Cara Menyambungkan ke Database MySQL XAMPP Setelah Pulih

1. **Tidak perlu merombak frontend, route, controller, service, maupun auth.**
2. Kirimkan/lihat struktur tabel database asli Anda (misalnya hasil `SHOW CREATE TABLE` tiap tabel atau ekspor struktur `.sql`).
3. Sesuaikan nama tabel, kolom, dan mapper baris di:
   `src/repositories/mysql/mysqlRepositories.ts`
4. Ubah konfigurasi `.env`:
   ```env
   DB_DRIVER=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=nama_database_xampp_anda
   ```
5. Uji koneksi lewat `GET http://127.0.0.1:4000/api/health` — pastikan `"mysqlConnected": true`.

---

## Daftar Endpoint Utama

* `GET /api/health` — Status server & koneksi database
* `POST /api/auth/login` | `GET /api/auth/me` | `POST /api/auth/logout`
* `GET /api/dashboard/principal` | `/teacher` | `/operator`
* CRUD Master (Operator): `/api/employees`, `/api/classes`, `/api/subjects`, `/api/students`, `/api/schedules`, `/api/users`
* `GET /api/attendances` | `POST /api/attendances/check-in` | `GET /api/attendances/export`
* `GET /api/materials` | `POST /api/materials` *(multipart)* | `GET /api/materials/:id/download` | `GET /api/materials/export`
* `GET /api/audit-logs` | `GET /api/audit-logs/export` *(read-only)*

