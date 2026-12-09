
import type { Response } from "express";
import type { AuthRequest } from
    "../middleware/auth.middleware";

import { availabilityRepository } from
    "../repositories/availability.repository";

import { availabilityService } from
    "../services/availability.service";

import {
    doctorIdSchema,
    workingHoursSchema,
    leaveSchema
} from "../validators/availability.validators";

export const getDoctorDetails = async (
    req: AuthRequest,
    res: Response
) => {
    const id = doctorIdSchema.parse(req.params.id);

    const data =
        await availabilityService.getDoctorDetails(id);

    res.json({ success: true, data });
};

export const getFreeSlots = async (
    req: AuthRequest,
    res: Response
) => {
    const id = doctorIdSchema.parse(req.params.id);

    const data =
        await availabilityService.getFreeSlots(id);

    res.json({ success: true, data });
};

export const setWorkingHours = async (
    req: AuthRequest,
    res: Response
) => {
    const id = doctorIdSchema.parse(req.params.id);
    const body = workingHoursSchema.parse(req.body);

    const data =
        await availabilityRepository.setWorkingHours(
            id,
            req.user!.id,
            req.user!.role,
            body
        );

    res.json({
        success: true,
        message: "Working hours updated successfully",
        data
    });
};

export const addLeave = async (
    req: AuthRequest,
    res: Response
) => {
    const id = doctorIdSchema.parse(req.params.id);
    const body = leaveSchema.parse(req.body);

    const result =
        await availabilityRepository.addLeave(
            id,
            req.user!.id,
            req.user!.role,
            body
        );

    if (result.conflict) {
        res.status(409).json({
            success: false,
            message: "Cancel conflicting appointments first",
            error: {
                code: "LEAVE_CONFLICT",
                message: "Cancel conflicting appointments first",
                details: result.appointments
            }
        });
        return;
    }

    res.status(201).json({
        success: true,
        message: "Leave added successfully",
        data: result.leave
    });
};

export const getLeaves = async (
    req: AuthRequest,
    res: Response
) => {
    const id = doctorIdSchema.parse(req.params.id);

    const data =
        await availabilityRepository.getLeaves(
            id,
            req.user!.id,
            req.user!.role
        );

    res.json({ success: true, data });
};

export const removeLeave = async (req: AuthRequest, res: Response) => {
    const id = doctorIdSchema.parse(req.params.id);
    const leaveId = doctorIdSchema.parse(req.params.leaveId);
    await availabilityRepository.removeLeave(id, leaveId, req.user!.id, req.user!.role);
    res.json({ success: true, message: "Leave removed successfully" });
};
