import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

export const appointmentRepository = {
    async create(
        userId: string,
        doctorId: string,
        date: string,
        time: string,
        reason: string
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const patientResult = await client.query(
                `SELECT id FROM patients
                 WHERE user_id = $1`,
                [userId]
            );

            if (patientResult.rowCount === 0) {
                throw new AppError(
                    "Patient profile not found",
                    404,
                    "PATIENT_NOT_FOUND"
                );
            }

            const patientId = patientResult.rows[0].id;

            const doctorResult = await client.query(
                `SELECT id FROM doctors
                 WHERE id = $1 AND is_active = TRUE
                 FOR UPDATE`,
                [doctorId]
            );

            if (doctorResult.rowCount === 0) {
                throw new AppError(
                    "Doctor not available",
                    404,
                    "DOCTOR_NOT_AVAILABLE"
                );
            }

            const existing = await client.query(
                `SELECT id FROM appointments
                 WHERE doctor_id = $1
                 AND appointments_date = $2
                 AND appointments_time = $3
                 AND status != 'cancelled'`,
                [doctorId, date, time]
            );

            if ((existing.rowCount ?? 0) > 0) {
                throw new AppError(
                    "Appointment slot already booked",
                    409,
                    "SLOT_ALREADY_BOOKED"
                );
            }

            const result = await client.query(
                `INSERT INTO appointments (
                    patients_id,
                    doctor_id,
                    appointments_date,
                    appointments_time,
                    reason
                )
                VALUES ($1, $2, $3, $4, $5)
                RETURNING *`,
                [patientId, doctorId, date, time, reason]
            );

            await client.query("COMMIT");
            return result.rows[0];

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },
};