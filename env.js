"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = require("dotenv");
const zod_1 = require("zod");
const path_1 = __importDefault(require("path"));
(0, dotenv_1.config)();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(["development", "test", "production"]).default("development"),
    PORT: zod_1.z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: zod_1.z.string().min(1).default("127.0.0.1"),
    DB_DRIVER: zod_1.z.enum(["mock", "mysql"]).default("mock"),
    MOCK_DB_FILE: zod_1.z.string().min(1).default("./data/mock-db.json"),
    DB_HOST: zod_1.z.string().min(1).default("127.0.0.1"),
    DB_PORT: zod_1.z.coerce.number().int().min(1).max(65535).default(3306),
    DB_USER: zod_1.z.string().min(1).default("root"),
    DB_PASSWORD: zod_1.z.string().default(""),
    DB_NAME: zod_1.z.string().min(1).default("min3metro_monitoring"),
    DB_POOL_LIMIT: zod_1.z.coerce.number().int().min(1).max(100).default(10),
    JWT_SECRET: zod_1.z.string().min(16, "JWT_SECRET minimal 16 karakter"),
    JWT_EXPIRES_IN: zod_1.z.string().min(1).default("8h"),
    CORS_ORIGINS: zod_1.z
        .string()
        .default("http://localhost:3000,http://127.0.0.1:3000"),
    UPLOAD_DIR: zod_1.z.string().min(1).default("./uploads"),
    MAX_UPLOAD_MB: zod_1.z.coerce.number().positive().max(25).default(5),
    MATERIAL_GRACE_MINUTES: zod_1.z.coerce.number().int().min(0).max(180).default(20)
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
    JWT_SECRET: process.env.JWT_SECRET ??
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
exports.env = {
    ...raw,
    uploadDirAbsolute: path_1.default.resolve(process.cwd(), raw.UPLOAD_DIR),
    mockDbFileAbsolute: path_1.default.resolve(process.cwd(), raw.MOCK_DB_FILE),
    maxUploadBytes: Math.round(raw.MAX_UPLOAD_MB * 1024 * 1024),
    corsOriginsList: raw.CORS_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
};
//# sourceMappingURL=env.js.map