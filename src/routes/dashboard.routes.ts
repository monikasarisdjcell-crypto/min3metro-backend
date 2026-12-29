import { FastifyInstance } from "fastify";
import { requireRole } from "../middlewares/auth";
import { DashboardService } from "../services/dashboardService";

export function registerDashboardRoutes(
  app: FastifyInstance,
  dashboardService: DashboardService
): void {
  app.get(
    "/api/dashboard/principal",
    { preHandler: [requireRole("kepala")] },
    async () => {
      const data = await dashboardService.getPrincipalSummary();
      return { success: true, data };
    }
  );

  app.get(
    "/api/dashboard/teacher",
    { preHandler: [requireRole("guru")] },
    async (request) => {
      const data = await dashboardService.getTeacherSummary(request.user.pegawaiId);
      return { success: true, data };
    }
  );

  app.get(
    "/api/dashboard/operator",
    { preHandler: [requireRole("operator")] },
    async () => {
      const data = await dashboardService.getOperatorSummary();
      return { success: true, data };
    }
  );
}
