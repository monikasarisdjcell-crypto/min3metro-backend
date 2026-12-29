import { DayName } from "../types/domain";

/**
 * Helper waktu menggunakan zona Asia/Jakarta (WIB, UTC+7)
 * agar selaras dengan jam operasional MIN 3 Metro.
 */

const DAY_NAMES_ID: DayName[] = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu"
];

export function getTodayIsoWib(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(now); // YYYY-MM-DD
}

export function getDateOffsetIsoWib(daysOffset: number): string {
  const shifted = new Date(Date.now() + daysOffset * 86_400_000);
  return getTodayIsoWib(shifted);
}

export function getCurrentTimeHMWib(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  return formatter.format(now); // HH:MM
}

export function getCurrentDateTimeSqlWib(now: Date = new Date()): string {
  return `${getTodayIsoWib(now)} ${getCurrentTimeHMWib(now)}:00`;
}

export function getCurrentTimestampWib(now: Date = new Date()): string {
  return `${getTodayIsoWib(now)} ${getCurrentTimeHMWib(now)}`;
}

export function getDayNameFromIsoDate(isoDate: string): DayName {
  const parts = isoDate.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = (parts[1] ?? 1) - 1;
  const d = parts[2] ?? 1;
  const utcDay = new Date(Date.UTC(y, m, d)).getUTCDay();
  return DAY_NAMES_ID[utcDay] ?? "Senin";
}

export function toHM(value: unknown): string {
  const str = String(value ?? "");
  if (!str) return "";
  // Jika format DATETIME "YYYY-MM-DD HH:MM:SS" atau "YYYY-MM-DDTHH:MM..."
  const matchDt = /[ T](\d{2}:\d{2})/.exec(str);
  if (matchDt && matchDt[1]) return matchDt[1];
  // Jika format TIME "HH:MM:SS" atau "HH:MM"
  const matchT = /^(\d{2}:\d{2})/.exec(str);
  if (matchT && matchT[1]) return matchT[1];
  return str;
}

export function parseTimeToMinutes(hm: string): number {
  const short = toHM(hm);
  const parts = short.split(":");
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  return h * 60 + m;
}

export function addMinutesToHM(hm: string, minutesToAdd: number): string {
  const total = parseTimeToMinutes(hm) + minutesToAdd;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function computeLateMinutes(actualHM: string, scheduledStartHM: string): number {
  return Math.max(0, parseTimeToMinutes(actualHM) - parseTimeToMinutes(scheduledStartHM));
}

export function computeAttendanceMetrics(
  checkInDateTime: string | null,
  startTime: string
): { status: "Hadir" | "Terlambat" | "Belum presensi"; lateMinutes: number; checkInTime: string } {
  if (!checkInDateTime) {
    return { status: "Belum presensi", lateMinutes: 0, checkInTime: "" };
  }
  const hm = toHM(checkInDateTime);
  const late = computeLateMinutes(hm, startTime);
  return {
    status: late > 0 ? "Terlambat" : "Hadir",
    lateMinutes: late,
    checkInTime: hm
  };
}

export function computeMaterialMetrics(
  submittedDateTime: string | null,
  endTime: string,
  graceMinutes: number
): { status: "Tepat waktu" | "Terlambat" | "Belum diunggah"; submittedAt: string; deadlineAt: string } {
  const deadlineAt = addMinutesToHM(endTime, graceMinutes);
  if (!submittedDateTime) {
    return { status: "Belum diunggah", submittedAt: "", deadlineAt };
  }
  const hm = toHM(submittedDateTime);
  const isLate = parseTimeToMinutes(hm) > parseTimeToMinutes(deadlineAt);
  return {
    status: isLate ? "Terlambat" : "Tepat waktu",
    submittedAt: hm,
    deadlineAt
  };
}
