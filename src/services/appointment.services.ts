import { appointmentRepository } from
    "../repositories/appointment.repository";

import type { CreateAppointmentInput } from
    "../validators/appointment.validators";

import { AppError } from "../utils/app-error";

export const appointmentService = {

    async createAppointment(
        userId: string,
        data: CreateAppointmentInput
    ) {
        return appointmentRepository.create(
            userId,
            data.doctorId,
            data.date,
            data.time,
            data.reason,
            data.prescriptionIds
        );
    },

    async getAppointments(
        userId: string,
        role: string,
        page = 1,
        limit = 50
    ) {
        return appointmentRepository.getAll(
            userId,
            role,
            page,
            limit
        );
    },

    async getAppointment(
        id: string,
        userId: string,
        role: string
    ) {
        const appointment =
            await appointmentRepository.getById(
                id,
                userId,
                role
            );

        if (!appointment) {
            throw new AppError(
                "Appointment not found",
                404,
                "APPOINTMENT_NOT_FOUND"
            );
        }

        return appointment;
    },

    async updateAppointmentStatus(
        id: string,
        userId: string,
        role: string,
        status: string,
        reason?: string
    ) {
        return appointmentRepository.updateStatus(
            id,
            userId,
            role,
            status,
            reason
        );
    }
};