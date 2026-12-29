import { config as loadDotEnv } from "dotenv";
import { z } from "zod";
import path from "path";

loadDotEnv();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default("127.0.0.1"),

  DB_DRIVER: z.enum(["mock", "mysql"]).default("mock"),
  MOCK_DB_FILE: z.string().min(1).default("./data/mock-db.json"),

  DB_HOST: z.string().min(1).default("127.0.0.1"),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1).default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().min(1).default("min3metro_monitoring"),
  DB_POOL_LIMIT: z.coerce.number().int().min(1).max(100).default(10),

  JWT_SECRET: z.string().min(16, "JWT_SECRET minimal 16 karakter"),
  JWT_EXPIRES_IN: z.string().min(1).default("8h"),

  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://127.0.0.1:3000"),

  UPLOAD_DIR: z.string().min(1).default("./uploads"),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(25).default(5),
  MATERIAL_GRACE_MINUTES: z.coerce.number().int().min(0).max(180).default(20)
});

const parsed = envSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  HOST: process.env.HOST,
  DB_DRIVER: process.env.DB_DRIVER,
  MOCK_DB_FILE: process.env.MOCK_DB_FILE,
  DB_HOST: process.env.DB_HOST,
  DB_PORT: process.env.DB_PORT,
  DB_USER: process.env.DB_USER,
  DB_PASSWORD: process.env.DB_PASSWORD,
  DB_NAME: process.env.DB_NAME,
  DB_POOL_LIMIT: process.env.DB_POOL_LIMIT,
  JWT_SECRET:
    process.env.JWT_SECRET ??
    (process.env.NODE_ENV === "production"
      ? undefined
      : "dev_only_secret_ganti_saat_produksi_min3metro_2026"),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,
  CORS_ORIGINS: process.env.CORS_ORIGINS,
  UPLOAD_DIR: process.env.UPLOAD_DIR,
  MAX_UPLOAD_MB: process.env.MAX_UPLOAD_MB,
  MATERIAL_GRACE_MINUTES: process.env.MATERIAL_GRACE_MINUTES
});

if (!parsed.success) {
  console.error("Konfigurasi .env tidak valid:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  uploadDirAbsolute: path.resolve(process.cwd(), raw.UPLOAD_DIR),
  mockDbFileAbsolute: path.resolve(process.cwd(), raw.MOCK_DB_FILE),
  maxUploadBytes: Math.round(raw.MAX_UPLOAD_MB * 1024 * 1024),
  corsOriginsList: raw.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
} as const;

export type AppEnv = typeof env;

