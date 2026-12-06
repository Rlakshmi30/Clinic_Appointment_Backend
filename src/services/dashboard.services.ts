import { dashboardRepository } from "../repositories/dashboard.repository";
import { AppError } from "../utils/app-error";

export const dashboardService = {
    async getDashboard(
        userId: string,
        role: string
    ) {
        console.log("Dashboard user role:", role);
        switch (role) {
            case "admin":
                return dashboardRepository.getAdminDashboard();
            case "doctor":
                return dashboardRepository.getDoctorDashboard(userId);
            case "patient":
                return dashboardRepository.getPatientDashboard(userId);
            default: 
            throw new AppError(
                "Access denied",
                403,
                "FORBIDDEN"
            );   
        }
    }
};