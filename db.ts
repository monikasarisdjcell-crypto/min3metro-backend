import mysql, { Pool } from "mysql2/promise";
import { env } from "./env";

let poolInstance: Pool | null = null;

/**
 * Lazy initialization pool MySQL.
 * Pool hanya dibuat ketika DB_DRIVER=mysql agar mode mock berjalan tanpa error
 * selama XAMPP/MySQL belum aktif.
 */
export function getMysqlPool(): Pool {
  if (!poolInstance) {
    poolInstance = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      waitForConnections: true,
      connectionLimit: env.DB_POOL_LIMIT,
      queueLimit: 0,
      timezone: "+07:00",
      dateStrings: true,
      ssl: {
        rejectUnauthorized: false
      }
    });
  }
  return poolInstance;
}
export async function pingMysql(): Promise<boolean> {
  try {
    const pool = getMysqlPool();
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

export async function closeMysqlPool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}

