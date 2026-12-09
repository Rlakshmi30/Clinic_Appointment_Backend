import { appointmentRepository } from "../repositories/appointment.repository";

import type { Response } from "express";
import type { AuthRequest } from
    "../middleware/auth.middleware";

import { appointmentService } from
    "../services/appointment.services";

import {
    createAppointmentSchema,
    appointmentIdSchema,
    updateAppointmentStatusSchema,
    rescheduleSchema
} from "../validators/appointment.validators";

import { AppError } from "../utils/app-error";
import { z } from "zod";

const paginationSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(50)
});

export const createAppointmentController = async (
    req: AuthRequest,
    res: Response
) => {
    if (!req.user) {
        throw new AppError("Unauthorized", 401);
    }

    const parsed = createAppointmentSchema.safeParse(req.body);

    if (!parsed.success) {
        throw new AppError(
            "Invalid appointment details",
            400, "VALIDATION_ERROR"
        );
    }

    const data =
        await appointmentService.createAppointment(
            req.user.id,
            parsed.data
        );

    res.status(201).json({
        success: true,
        message: "Appointment booked successfully",
        data
    });
};

export const getAppointmentsController = async (
    req: AuthRequest,
    res: Response
) => {
    if (!req.user) {
        throw new AppError("Unauthorized", 401);
    }

    const parsed = paginationSchema.safeParse(req.query);

    if (!parsed.success) {
        throw new AppError(
            "Invalid pagination", 400,
            "VALIDATION_ERROR"
        );
    }

    const { page, limit } = parsed.data;

    const data =
        await appointmentService.getAppointments(
            req.user.id,
            req.user.role,
            page,
            limit
        );

    res.json({
        success: true,
        data,
        pagination: { page, limit }
    });
};

export const getAppointmentController = async (
    req: AuthRequest,
    res: Response
) => {
    if (!req.user) {
        throw new AppError("Unauthorized", 401);
    }

    const id = appointmentIdSchema.safeParse(req.params.id);

    if (!id.success) {
        throw new AppError(
            "Invalid appointment ID", 400,
            "VALIDATION_ERROR"
        );
    }

    const data =
        await appointmentService.getAppointment(
            id.data,
            req.user.id,
            req.user.role
        );

    res.json({ success: true, data });
};

export const updateAppointmentStatusController = async (
    req: AuthRequest,
    res: Response
) => {
    if (!req.user) {
        throw new AppError("Unauthorized", 401);
    }

    const id = appointmentIdSchema.safeParse(req.params.id);

    const body =
        updateAppointmentStatusSchema.safeParse(req.body);

    if (!id.success || !body.success) {
        throw new AppError(
            "Invalid appointment details",
            400, "VALIDATION_ERROR"
        );
    }

    const data =
        await appointmentService.updateAppointmentStatus(
            id.data,
            req.user.id,
            req.user.role,
            body.data.status,
            body.data.reason
        );

    res.json({
        success: true,
        message: "Appointment status updated successfully",
        data
    });
};

export const rescheduleAppointment = async (req: AuthRequest, res: Response) => {
    const id = appointmentIdSchema.parse(req.params.id);
    const data = await appointmentRepository.reschedule(id, req.user!.id, rescheduleSchema.parse(req.body));
    res.json({ success: true, message: "Appointment rescheduled", data });
};
