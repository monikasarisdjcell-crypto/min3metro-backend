"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildApp = buildApp;
const cors_1 = __importDefault(require("@fastify/cors"));
const helmet_1 = __importDefault(require("@fastify/helmet"));
const jwt_1 = __importDefault(require("@fastify/jwt"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const fastify_1 = __importDefault(require("fastify"));
const env_1 = require("./config/env");
const errorHandler_1 = require("./middlewares/errorHandler");
const repositories_1 = require("./repositories");
const attendance_routes_1 = require("./routes/attendance.routes");
const audit_routes_1 = require("./routes/audit.routes");
const auth_routes_1 = require("./routes/auth.routes");
const dashboard_routes_1 = require("./routes/dashboard.routes");
const health_routes_1 = require("./routes/health.routes");
const master_routes_1 = require("./routes/master.routes");
const material_routes_1 = require("./routes/material.routes");
const attendanceService_1 = require("./services/attendanceService");
const auditService_1 = require("./services/auditService");
const authService_1 = require("./services/authService");
const dashboardService_1 = require("./services/dashboardService");
const materialService_1 = require("./services/materialService");
async function buildApp(options = {}) {
    const app = (0, fastify_1.default)({
        logger: options.logger ?? env_1.env.NODE_ENV !== "test"
    });
    app.setErrorHandler(errorHandler_1.globalErrorHandler);
    await app.register(helmet_1.default, {
        contentSecurityPolicy: false
    });
    await app.register(cors_1.default, {
        origin: (origin, callback) => {
            if (!origin) {
                callback(null, true);
                return;
            }
            if (env_1.env.corsOriginsList.includes("*") || env_1.env.corsOriginsList.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(new Error(`Origin tidak diizinkan oleh CORS: ${origin}`), false);
        },
        exposedHeaders: ["Content-Disposition"],
        credentials: true
    });
    await app.register(jwt_1.default, {
        secret: env_1.env.JWT_SECRET
    });
    await app.register(multipart_1.default, {
        limits: {
            fileSize: env_1.env.maxUploadBytes,
            files: 1
        }
    });
    const repos = options.repositories ?? (0, repositories_1.createRepositories)();
    const auditService = new auditService_1.AuditService(repos.auditLogs);
    const authService = new authService_1.AuthService(repos.users, auditService);
    const dashboardService = new dashboardService_1.DashboardService(repos);
    const attendanceService = new attendanceService_1.AttendanceService(repos, auditService);
    const materialService = new materialService_1.MaterialService(repos, auditService);
    (0, health_routes_1.registerHealthRoutes)(app, repos);
    (0, auth_routes_1.registerAuthRoutes)(app, authService, auditService);
    (0, dashboard_routes_1.registerDashboardRoutes)(app, dashboardService);
    (0, master_routes_1.registerMasterRoutes)(app, repos, auditService);
    (0, attendance_routes_1.registerAttendanceRoutes)(app, repos, attendanceService, auditService);
    (0, material_routes_1.registerMaterialRoutes)(app, repos, materialService, auditService);
    (0, audit_routes_1.registerAuditRoutes)(app, repos);
    app.setNotFoundHandler((_request, reply) => {
        reply.status(404).send({
            success: false,
            error: {
                code: "NOT_FOUND",
                message: "Endpoint API tidak ditemukan."
            }
        });
    });
    return app;
}
//# sourceMappingURL=app.js.map