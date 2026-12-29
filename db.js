"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMysqlPool = getMysqlPool;
exports.pingMysql = pingMysql;
exports.closeMysqlPool = closeMysqlPool;
const promise_1 = __importDefault(require("mysql2/promise"));
const env_1 = require("./env");
let poolInstance = null;
/**
 * Lazy initialization pool MySQL.
 * Pool hanya dibuat ketika DB_DRIVER=mysql agar mode mock berjalan tanpa error
 * selama XAMPP/MySQL belum aktif.
 */
function getMysqlPool() {
    if (!poolInstance) {
        poolInstance = promise_1.default.createPool({
            host: env_1.env.DB_HOST,
            port: env_1.env.DB_PORT,
            user: env_1.env.DB_USER,
            password: env_1.env.DB_PASSWORD,
            database: env_1.env.DB_NAME,
            waitForConnections: true,
            connectionLimit: env_1.env.DB_POOL_LIMIT,
            queueLimit: 0,
            timezone: "+07:00",
            dateStrings: true
        });
    }
    return poolInstance;
}
async function pingMysql() {
    try {
        const pool = getMysqlPool();
        await pool.query("SELECT 1");
        return true;
    }
    catch {
        return false;
    }
}
async function closeMysqlPool() {
    if (poolInstance) {
        await poolInstance.end();
        poolInstance = null;
    }
}
//# sourceMappingURL=db.js.map