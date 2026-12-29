"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerDashboardRoutes = registerDashboardRoutes;
const auth_1 = require("../middlewares/auth");
function registerDashboardRoutes(app, dashboardService) {
    app.get("/api/dashboard/principal", { preHandler: [(0, auth_1.requireRole)("kepala")] }, async () => {
        const data = await dashboardService.getPrincipalSummary();
        return { success: true, data };
    });
    app.get("/api/dashboard/teacher", { preHandler: [(0, auth_1.requireRole)("guru")] }, async (request) => {
        const data = await dashboardService.getTeacherSummary(request.user.pegawaiId);
        return { success: true, data };
    });
    app.get("/api/dashboard/operator", { preHandler: [(0, auth_1.requireRole)("operator")] }, async () => {
        const data = await dashboardService.getOperatorSummary();
        return { success: true, data };
    });
}
//# sourceMappingURL=dashboard.routes.js.map