
import type { Response } from "express";

import type { AuthRequest } from
    "../middleware/auth.middleware";

import { prescriptionService } from
    "../services/prescription.service";

import { prescriptionRepository } from
    "../repositories/prescription.repository";

import {
    prescriptionIdSchema,
    prescriptionUploadSchema,
    attachmentSchema
} from "../validators/prescription.validators";

import { AppError } from "../utils/app-error";

export const uploadPrescription = async (
    req: AuthRequest,
    res: Response
) => {
    if (!req.file) {
        throw new AppError(
            "Prescription file is required", 400
        );
    }

    const body = prescriptionUploadSchema.parse(req.body);

    const data = await prescriptionService.upload(
        req.user!.id,
        req.file,
        body.title,
        body.prescriptionDate
    );

    res.status(201).json({
        success: true,
        message: "Prescription uploaded successfully",
        data
    });
};

export const getPrescriptions = async (
    req: AuthRequest,
    res: Response
) => {
    const data = await prescriptionRepository.getAll(
        req.user!.id
    );

    res.json({ success: true, data });
};

export const getPrescription = async (
    req: AuthRequest,
    res: Response
) => {
    const id = prescriptionIdSchema.parse(req.params.id);

    const record = await prescriptionRepository.getById(
        id,
        req.user!.id,
        req.user!.role
    );

    res.json({
        success: true,
        data: {
            id: record.id,
            title: record.title,
            prescription_date: record.prescription_date,
            original_filename: record.original_filename,
            mime_type: record.mime_type,
            file_size: record.file_size,
            status: record.status,
            ai_summary: record.ai_summary,
            created_at: record.created_at,
            disclaimer:
                "AI-generated summary. May contain errors. Always check the original prescription."
        }
    });
};

export const downloadPrescription = async (
    req: AuthRequest,
    res: Response
) => {
    const id = prescriptionIdSchema.parse(req.params.id);

    const { prescription, buffer } =
        await prescriptionService.download(
            id,
            req.user!.id,
            req.user!.role
        );

    res.setHeader(
        "Content-Type",
        prescription.mime_type
    );

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
        "Content-Disposition",
        "attachment"
    );

    res.send(buffer);
};

export const deletePrescription = async (
    req: AuthRequest,
    res: Response
) => {
    const id = prescriptionIdSchema.parse(req.params.id);

    await prescriptionService.remove(
        id, req.user!.id
    );

    res.json({
        success: true,
        message: "Prescription deleted successfully"
    });
};

export const attachPrescription = async (
    req: AuthRequest,
    res: Response
) => {
    const appointmentId =
        prescriptionIdSchema.parse(
            req.params.appointmentId
        );

    const body = attachmentSchema.parse(req.body);

    const data = await prescriptionRepository.attach(
        appointmentId,
        body.prescriptionId,
        req.user!.id
    );

    res.status(201).json({
        success: true,
        message: "Prescription attached successfully",
        data
    });
};
export const getAppointmentPrescriptions = async (
    req: AuthRequest,
    res: Response
) => {
    const appointmentId =
        prescriptionIdSchema.parse(
            req.params.appointmentId
        );

    const data =
        await prescriptionRepository.getByAppointment(
            appointmentId,
            req.user!.id,
            req.user!.role
        );

    res.json({
        success: true,
        data
    });
};

export const retryPrescription = async (
    req: AuthRequest,
    res: Response
) => {
    const id = prescriptionIdSchema.parse(req.params.id);

    const data = await prescriptionService.retry(
        id, req.user!.id
    );

    res.status(202).json({
        success: true,
        message: "Prescription queued for processing",
        data
    });
};
