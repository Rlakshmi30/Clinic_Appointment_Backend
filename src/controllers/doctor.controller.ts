
import type { Request, Response } from "express";
import { z } from "zod";

import {
    createDoctorServices,
    getAllDoctorsServices,
    deactivateDoctorServices,
    getSpecializationsServices
} from "../services/doctor.service";

import { createDoctorSchema } from
    "../validators/doctor.validators";

import { AppError } from "../utils/app-error";

const filterSchema = z.object({
    search: z.string().trim().max(100).optional(),

    specialization:
        z.string().trim().max(100).optional(),

    sort: z.enum([
        "name",
        "fee_asc",
        "fee_desc",
        "experience_asc",
        "experience_desc"
    ]).default("name"),

    page: z.coerce.number()
        .int().min(1).default(1),

    limit: z.coerce.number()
        .int().min(1).max(50).default(20)
});

export const createDoctorController = async (
    req: Request,
    res: Response
) => {
    const parsed = createDoctorSchema.safeParse(
        req.body
    );

    if (!parsed.success) {
        res.status(400).json({
            success: false,
            message: "Invalid doctor details",
            errors: parsed.error.issues,
            error: {
                code: "VALIDATION_ERROR",
                message: "Invalid doctor details",
                details: parsed.error.issues
            }
        });
        return;
    }

    const doctor = await createDoctorServices(
        parsed.data
    );

    res.status(201).json({
        success: true,
        message: "Doctor created successfully",
        data: doctor
    });
};

export const getAllDoctorsController = async (
    req: Request,
    res: Response
) => {
    const parsed = filterSchema.safeParse(req.query);

    if (!parsed.success) {
        throw new AppError(
            "Invalid doctor filters", 400
        );
    }

    const result = await getAllDoctorsServices(
        parsed.data
    );

    res.json({
        success: true,
        message: "Doctors fetched successfully",
        data: result.doctors,
        pagination: result.pagination
    });
};

export const deactivateDoctorController = async (
    req: Request,
    res: Response
) => {
    const id = z.string().uuid().safeParse(
        req.params.id
    );

    if (!id.success) {
        throw new AppError(
            "Invalid doctor ID", 400
        );
    }

    const data = await deactivateDoctorServices(
        id.data
    );

    res.json({
        success: true,
        message: "Doctor deactivated successfully",
        data
    });
};

export const getSpecializationsController = async (
    _req: Request,
    res: Response
) => {
    const data = await getSpecializationsServices();

    res.json({
        success: true,
        data
    });
};
