import { Response, NextFunction } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { dashboardService } from "../services/dashboard.services";
import { AppError } from "../utils/app-error";

export const getDashboardController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.user) {
            throw new AppError(
                "Authentiucation required",
                401,
                "UNAUTHORIZED"
            );
        }
        const dashboard = await dashboardService.getDashboard(
            req.user.id,
            req.user.role
        );
        res.status(200).json({
            success: true,
            message: "Dashboard fetched successfully",
            role: req.user.role,
            data: dashboard
        });
    } catch (error) {
    console.error("DASHBOARD ERROR:", error);
    next(error);
}
};