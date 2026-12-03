import { Response, NextFunction } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { appointmentService } from "../services/appointment.services";
import { createAppointmentSchema } from "../validators/appointment.validators";
import { AppError } from "../utils/app-error";
import { success } from "zod";

export const createAppointmentController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.user) {
            throw new AppError(
                "Authentication required",
                401,
                "UNAUTHORIZED"
            );
        }

        const parsed = createAppointmentSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new AppError(
                "Invalid appointment details",
                400,
                "VALIDATION_ERROR"
            );
        }
        const appointment = await appointmentService.createAppointment(
            req.user.id,
            parsed.data
        );
        res.status(201).json({
            success: true,
            message: "Appointment booked successfully",
            data: appointment,
        });

    } catch (error) {
        next(error);
    }
};