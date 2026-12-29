import { FastifyInstance } from "fastify";
import { env } from "../config/env";
import { pingMysql } from "../config/db";
import { Repositories } from "../types/repositories";
import { getCurrentTimestampWib } from "../utils/time";

export function registerHealthRoutes(app: FastifyInstance, repos: Repositories): void {
  app.get("/api/health", async () => {
    const mysqlOk = env.DB_DRIVER === "mysql" ? await pingMysql() : null;
    return {
      success: true,
      data: {
        status: "ok",
        service: "min3metro-backend",
        timestampWib: getCurrentTimestampWib(),
        dbDriver: repos.driver,
        mysqlConnected: mysqlOk
      }
    };
  });
}

