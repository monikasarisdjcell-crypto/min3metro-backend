import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import Fastify, { FastifyInstance } from "fastify";
import { env } from "./config/env";
import { globalErrorHandler } from "./middlewares/errorHandler";
import { createRepositories } from "./repositories";
import { registerAttendanceRoutes } from "./routes/attendance.routes";
import { registerAuditRoutes } from "./routes/audit.routes";
import { registerAuthRoutes } from "./routes/auth.routes";
import { registerDashboardRoutes } from "./routes/dashboard.routes";
import { registerHealthRoutes } from "./routes/health.routes";
import { registerMasterRoutes } from "./routes/master.routes";
import { registerMaterialRoutes } from "./routes/material.routes";
import { AttendanceService } from "./services/attendanceService";
import { AuditService } from "./services/auditService";
import { AuthService } from "./services/authService";
import { DashboardService } from "./services/dashboardService";
import { MaterialService } from "./services/materialService";
import { Repositories } from "./types/repositories";

export interface BuildAppOptions {
  repositories?: Repositories;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== "test"
  });

  app.setErrorHandler(globalErrorHandler);

  await app.register(helmet, {
    contentSecurityPolicy: false
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (env.corsOriginsList.includes("*") || env.corsOriginsList.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin tidak diizinkan oleh CORS: ${origin}`), false);
    },
    exposedHeaders: ["Content-Disposition"],
    credentials: true
  });

  await app.register(jwt, {
    secret: env.JWT_SECRET
  });

  await app.register(multipart, {
    limits: {
      fileSize: env.maxUploadBytes,
      files: 1
    }
  });

  const repos = options.repositories ?? createRepositories();
  const auditService = new AuditService(repos.auditLogs);
  const authService = new AuthService(repos.users, auditService);
  const dashboardService = new DashboardService(repos);
  const attendanceService = new AttendanceService(repos, auditService);
  const materialService = new MaterialService(repos, auditService);

  registerHealthRoutes(app, repos);
  registerAuthRoutes(app, authService, auditService);
  registerDashboardRoutes(app, dashboardService);
  registerMasterRoutes(app, repos, auditService);
  registerAttendanceRoutes(app, repos, attendanceService, auditService);
  registerMaterialRoutes(app, repos, materialService, auditService);
  registerAuditRoutes(app, repos);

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

