-- ==========================================================
-- REFERENSI SKEMA MYSQL UNTUK ADAPTER mysqlRepositories.ts
-- Catatan: Jika database XAMPP Anda sudah memiliki tabel sendiri,
-- Anda TIDAK wajib membuat ulang tabel dari file ini.
-- Cukup sesuaikan query & mapping kolom di:
--   src/repositories/mysql/mysqlRepositories.ts
-- ==========================================================

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(120) NOT NULL,
  role ENUM('kepala', 'guru', 'operator') NOT NULL,
  role_name VARCHAR(40) NOT NULL,
  status ENUM('Aktif', 'Nonaktif') NOT NULL DEFAULT 'Aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nip VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  position VARCHAR(100) NOT NULL,
  category ENUM('Pimpinan', 'Guru', 'Staf') NOT NULL,
  contact VARCHAR(40) DEFAULT '',
  status ENUM('Aktif', 'Cuti', 'Nonaktif') NOT NULL DEFAULT 'Aktif'
);

CREATE TABLE IF NOT EXISTS classes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE,
  grade VARCHAR(10) NOT NULL,
  homeroom VARCHAR(120) NOT NULL,
  room VARCHAR(30) NOT NULL,
  capacity INT NOT NULL DEFAULT 30
);

CREATE TABLE IF NOT EXISTS subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  category ENUM('Umum', 'Agama', 'Muatan Lokal') NOT NULL,
  status ENUM('Aktif', 'Nonaktif') NOT NULL DEFAULT 'Aktif'
);

CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nis VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  gender ENUM('L', 'P') NOT NULL,
  status ENUM('Aktif', 'Nonaktif') NOT NULL DEFAULT 'Aktif'
);

CREATE TABLE IF NOT EXISTS schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  day ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu') NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  teacher VARCHAR(120) NOT NULL,
  teacher_username VARCHAR(64) NOT NULL
);

CREATE TABLE IF NOT EXISTS attendances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id INT NOT NULL,
  date DATE NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  teacher VARCHAR(120) NOT NULL,
  teacher_username VARCHAR(64) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  check_in_time VARCHAR(5) DEFAULT '',
  status ENUM('Hadir', 'Terlambat', 'Belum presensi') NOT NULL DEFAULT 'Belum presensi',
  late_minutes INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_schedule_date (schedule_id, date)
);

CREATE TABLE IF NOT EXISTS materials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id INT NOT NULL,
  date DATE NOT NULL,
  class_name VARCHAR(20) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  teacher VARCHAR(120) NOT NULL,
  teacher_username VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  file_name VARCHAR(255) DEFAULT '',
  stored_file_name VARCHAR(255) DEFAULT '',
  mime_type VARCHAR(150) DEFAULT '',
  file_size INT NOT NULL DEFAULT 0,
  submitted_at VARCHAR(5) DEFAULT '',
  deadline_at VARCHAR(5) NOT NULL,
  status ENUM('Tepat waktu', 'Terlambat', 'Belum diunggah') NOT NULL DEFAULT 'Belum diunggah',
  UNIQUE KEY uq_material_schedule_date (schedule_id, date)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp VARCHAR(20) NOT NULL,
  username VARCHAR(64) NOT NULL,
  action VARCHAR(200) NOT NULL,
  target VARCHAR(200) NOT NULL,
  result ENUM('Berhasil', 'Gagal') NOT NULL DEFAULT 'Berhasil',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

