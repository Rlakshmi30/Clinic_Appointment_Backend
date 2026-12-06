import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

export const appointmentRepository = {

    // 1. Create Appointment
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
                 WHERE id = $1
                 AND is_active = TRUE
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

    // 2. Get All Appointments
    async getAll(userId: string, role: string) {

        const result = await pool.query(
            `SELECT
                a.*,
                pu.name AS patient_name,
                du.name AS doctor_name,
                d.specialization
             FROM appointments a
             JOIN patients p
                ON a.patients_id = p.id
             JOIN doctors d
                ON a.doctor_id = d.id
             JOIN users pu
                ON p.user_id = pu.id
             JOIN users du
                ON d.user_id = du.id
             WHERE (
                $2 = 'admin'
                OR ($2 = 'patient' AND p.user_id = $1)
                OR ($2 = 'doctor' AND d.user_id = $1)
             )
             ORDER BY
                a.appointments_date DESC,
                a.appointments_time DESC`,
            [userId, role]
        );

        return result.rows;
    },

    // 3. Get Single Appointment
    async getById(
        id: string,
        userId: string,
        role: string
    ) {
        const result = await pool.query(
            `SELECT
                a.*,
                pu.name AS patient_name,
                du.name AS doctor_name,
                d.specialization
             FROM appointments a
             JOIN patients p
                ON a.patients_id = p.id
             JOIN doctors d
                ON a.doctor_id = d.id
             JOIN users pu
                ON p.user_id = pu.id
             JOIN users du
                ON d.user_id = du.id
             WHERE a.id = $1
             AND (
                $3 = 'admin'
                OR ($3 = 'patient' AND p.user_id = $2)
                OR ($3 = 'doctor' AND d.user_id = $2)
             )`,
            [id, userId, role]
        );

        return result.rows[0];
    },

    // 4. Update Appointment Status
    async updateStatus(
        id: string,
        userId: string,
        role: string,
        status: string
    ) {
        const result = await pool.query(
            `UPDATE appointments a
             SET status = $4,
                 updated_at = CURRENT_TIMESTAMP
             FROM patients p, doctors d
             WHERE a.id = $1
             AND a.patients_id = p.id
             AND a.doctor_id = d.id

             AND (
                $3 = 'admin'
                OR ($3 = 'doctor' AND d.user_id = $2)
                OR (
                    $3 = 'patient'
                    AND p.user_id = $2
                    AND $4 = 'cancelled'
                )
             )

             AND (
                (a.status = 'pending'
                    AND $4 = 'confirmed')

                OR (a.status IN ('pending', 'confirmed')
                    AND $4 = 'cancelled')

                OR (a.status = 'confirmed'
                    AND $4 = 'completed')
             )

             RETURNING a.*`,
            [id, userId, role, status]
        );

        return result.rows[0];
    }
};