
import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

interface ConsultationInput {
    diagnosis: string;
    prescriptionText?: string;
    followUpAdvice?: string;
}

export const consultationRepository = {

    async save(
        appointmentId: string,
        userId: string,
        data: ConsultationInput
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const result = await client.query(
                `SELECT a.id, a.status, a.doctor_id
                 FROM appointments a
                 JOIN doctors d ON d.id = a.doctor_id
                 WHERE a.id = $1
                 AND d.user_id = $2
                 FOR UPDATE OF a`,
                [appointmentId, userId]
            );

            if (!result.rowCount) {
                throw new AppError(
                    "Appointment not found", 404
                );
            }

            const appointment = result.rows[0];

            if (appointment.status !== "COMPLETED") {
                throw new AppError(
                    "Appointment must be completed", 409
                );
            }

            const notes = await client.query(
                `INSERT INTO consultation_notes (
                    appointment_id,
                    doctor_id,
                    diagnosis,
                    prescription_text,
                    follow_up_advice
                 )
                 VALUES ($1,$2,$3,$4,$5)

                 ON CONFLICT (appointment_id)
                 DO UPDATE SET
                    diagnosis = EXCLUDED.diagnosis,
                    prescription_text =
                        EXCLUDED.prescription_text,
                    follow_up_advice =
                        EXCLUDED.follow_up_advice,
                    updated_at = NOW()

                 WHERE consultation_notes.created_at
                       >= NOW() - INTERVAL '24 hours'

                 RETURNING *`,
                [
                    appointmentId,
                    appointment.doctor_id,
                    data.diagnosis,
                    data.prescriptionText ?? null,
                    data.followUpAdvice ?? null
                ]
            );

            if (!notes.rowCount) {
                throw new AppError(
                    "Note editing window has expired",
                    409
                );
            }

            await client.query("COMMIT");

            return notes.rows[0];

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    async get(
        appointmentId: string,
        userId: string,
        role: string
    ) {
        const result = await pool.query(
            `SELECT cn.*
             FROM consultation_notes cn
             JOIN appointments a
                 ON a.id = cn.appointment_id
             JOIN doctors d
                 ON d.id = a.doctor_id
             JOIN patients p
                 ON p.id = a.patients_id
             WHERE cn.appointment_id = $1
             AND (
                 ($3 = 'doctor' AND d.user_id = $2)
                 OR
                 ($3 = 'patient' AND p.user_id = $2)
             )`,
            [appointmentId, userId, role]
        );

        if (!result.rowCount) {
            throw new AppError(
                "Consultation notes not found", 404
            );
        }

        return result.rows[0];
    }
};
