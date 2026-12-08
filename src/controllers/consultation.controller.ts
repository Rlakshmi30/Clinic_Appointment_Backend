
import type { Response } from "express";
import type { AuthRequest } from
    "../middleware/auth.middleware";

import { consultationService } from
    "../services/consultation.service";

import {
    consultationSchema,
    consultationIdSchema
} from "../validators/consultation.validators";

import { AppError } from "../utils/app-error";

export const saveConsultation = async (
    req: AuthRequest,
    res: Response
) => {
    const id = consultationIdSchema.safeParse(
        req.params.appointmentId
    );

    const body = consultationSchema.safeParse(req.body);

    if (!id.success || !body.success) {
        throw new AppError(
            "Invalid consultation details", 400
        );
    }

    const data = await consultationService.save(
        id.data,
        req.user!.id,
        body.data
    );

    res.status(200).json({
        success: true,
        message: "Consultation notes saved successfully",
        data
    });
};

export const getConsultation = async (
    req: AuthRequest,
    res: Response
) => {
    const id = consultationIdSchema.safeParse(
        req.params.appointmentId
    );

    if (!id.success) {
        throw new AppError(
            "Invalid appointment ID", 400
        );
    }

    const data = await consultationService.get(
        id.data,
        req.user!.id,
        req.user!.role
    );

    res.json({
        success: true,
        data
    });
};
