"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = require("./app");
const db_1 = require("./config/db");
const env_1 = require("./config/env");
const upload_1 = require("./utils/upload");
async function start() {
    await (0, upload_1.ensureUploadDir)();
    const app = await (0, app_1.buildApp)();
    const shutdown = async (signal) => {
        app.log.info(`Menerima sinyal ${signal}, menutup server...`);
        await app.close();
        await (0, db_1.closeMysqlPool)();
        process.exit(0);
    };
    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
    await app.listen({
        port: env_1.env.PORT,
        host: env_1.env.HOST
    });
    app.log.info(`Server MIN 3 Metro aktif di http://${env_1.env.HOST}:${env_1.env.PORT} (DB_DRIVER=${env_1.env.DB_DRIVER})`);
}
start().catch((err) => {
    console.error("Gagal menjalankan server:", err);
    process.exit(1);
});
//# sourceMappingURL=server.js.map