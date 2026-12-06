import { Response, NextFunction } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { appointmentService } from "../services/appointment.services";
import {
    createAppointmentSchema,
    appointmentIdSchema,
    appointmentStatusSchema
} from "../validators/appointment.validators";
import { AppError } from "../utils/app-error";

// 1. Create Appointment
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

        const appointment =
            await appointmentService.createAppointment(
                req.user.id,
                parsed.data
            );

        res.status(201).json({
            success: true,
            message: "Appointment booked successfully",
            data: appointment
        });

    } catch (error) {
        next(error);
    }
};


// 2. Get All Appointments
export const getAppointmentsController = async (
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

        const appointments =
            await appointmentService.getAppointments(
                req.user.id,
                req.user.role
            );

        res.status(200).json({
            success: true,
            message: "Appointments fetched successfully",
            data: appointments
        });

    } catch (error) {
        next(error);
    }
};


// 3. Get Single Appointment
export const getAppointmentController = async (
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

        const parsed = appointmentIdSchema.safeParse(
            req.params.id
        );

        if (!parsed.success) {
            throw new AppError(
                "Invalid appointment ID",
                400,
                "VALIDATION_ERROR"
            );
        }

        const appointment =
            await appointmentService.getAppointment(
                parsed.data,
                req.user.id,
                req.user.role
            );

        res.status(200).json({
            success: true,
            data: appointment
        });

} catch (error) {
    console.error("GET APPOINTMENTS ERROR:", error);
    next(error);
}};


// 4. Update Appointment Status
export const updateAppointmentStatusController = async (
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

        const id = appointmentIdSchema.safeParse(
            req.params.id
        );

        const status = appointmentStatusSchema.safeParse(
            req.body?.status
        );

        if (!id.success) {
    console.error("ID ERROR:", id.error.issues);

    throw new AppError(
        "Invalid appointment ID",
        400,
        "VALIDATION_ERROR"
    );
}

if (!status.success) {
    console.error("STATUS ERROR:", status.error.issues);
    console.log("Received body:", req.body);

    throw new AppError(
        "Invalid appointment status",
        400,
        "VALIDATION_ERROR"
    );
}

        if (
            req.user.role === "patient" &&
            status.data !== "cancelled"
        ) {
            throw new AppError(
                "Access denied",
                403,
                "FORBIDDEN"
            );
        }

        const appointment =
            await appointmentService.updateAppointmentStatus(
                id.data,
                req.user.id,
                req.user.role,
                status.data
            );

        res.status(200).json({
            success: true,
            message: "Appointment status updated successfully",
            data: appointment
        });

    } catch (error) {
        next(error);
    }
};