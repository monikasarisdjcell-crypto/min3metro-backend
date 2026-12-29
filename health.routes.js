"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerHealthRoutes = registerHealthRoutes;
const env_1 = require("../config/env");
const db_1 = require("../config/db");
const time_1 = require("../utils/time");
function registerHealthRoutes(app, repos) {
    app.get("/api/health", async () => {
        const mysqlOk = env_1.env.DB_DRIVER === "mysql" ? await (0, db_1.pingMysql)() : null;
        return {
            success: true,
            data: {
                status: "ok",
                service: "min3metro-backend",
                timestampWib: (0, time_1.getCurrentTimestampWib)(),
                dbDriver: repos.driver,
                mysqlConnected: mysqlOk
            }
        };
    });
}
//# sourceMappingURL=health.routes.js.map