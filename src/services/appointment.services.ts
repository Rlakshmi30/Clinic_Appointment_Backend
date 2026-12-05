import { appointmentRepository } from "../repositories/appointment.repository";
import { CreateAppointmentInput } from "../validators/appointment.validators";
import { AppError } from "../utils/app-error";

export const appointmentService = {

    // 1. Create Appointment
    async createAppointment(
        userId: string,
        data: CreateAppointmentInput
    ) {
        return appointmentRepository.create(
            userId,
            data.doctorId,
            data.date,
            data.time,
            data.reason
        );
    },

    // 2. Get All Appointments
    async getAppointments(
        userId: string,
        role: string
    ) {
        return appointmentRepository.getAll(
            userId,
            role
        );
    },

    // 3. Get Single Appointment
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

    // 4. Update Appointment Status
    async updateAppointmentStatus(
        id: string,
        userId: string,
        role: string,
        status: string
    ) {
        await this.getAppointment(id, userId, role);

        const appointment =
            await appointmentRepository.updateStatus(
                id,
                userId,
                role,
                status
            );

        if (!appointment) {
            throw new AppError(
                "Invalid appointment status transition",
                409,
                "INVALID_STATUS_TRANSITION"
            );
        }

        return appointment;
    }
};