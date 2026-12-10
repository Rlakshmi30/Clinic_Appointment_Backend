import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

interface PrescriptionInput {
    title?: string;
    prescriptionDate?: string;
    originalFilename: string;
    storagePath: string;
    mimeType: string;
    fileSize: number;
}

export const prescriptionRepository = {

    async create(
        userId: string,
        data: PrescriptionInput
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const patient = await client.query(
                `SELECT id FROM patients
                 WHERE user_id = $1
                 FOR UPDATE`,
                [userId]
            );

            if (!patient.rowCount) {
                throw new AppError(
                    "Patient not found", 404
                );
            }

            const patientId = patient.rows[0].id;

            const count = await client.query(
                `SELECT COUNT(*)::integer AS total
                 FROM prescriptions
                 WHERE patient_id = $1`,
                [patientId]
            );

            if (count.rows[0].total >= 10) {
                throw new AppError(
                    "Maximum 10 prescriptions allowed",
                    409,
                    "UPLOAD_LIMIT_REACHED"
                );
            }

            const result = await client.query(
                `INSERT INTO prescriptions (
                    patient_id,
                    title,
                    prescription_date,
                    original_filename,
                    storage_path,
                    mime_type,
                    file_size,
                    status
                 )
                 VALUES ($1,$2,$3,$4,$5,$6,$7,'PENDING')
                 RETURNING id, title, prescription_date,
                    original_filename, mime_type,
                    file_size, status, created_at`,
                [
                    patientId,
                    data.title ?? null,
                    data.prescriptionDate ?? null,
                    data.originalFilename,
                    data.storagePath,
                    data.mimeType,
                    data.fileSize
                ]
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

    async getAll(userId: string) {
        const result = await pool.query(
            `SELECT pr.id,
                    pr.title,
                    pr.prescription_date,
                    pr.original_filename,
                    pr.mime_type,
                    pr.file_size,
                    pr.status,
                    pr.ai_summary,
                    pr.created_at
             FROM prescriptions pr
             JOIN patients p ON p.id = pr.patient_id
             WHERE p.user_id = $1
             ORDER BY pr.created_at DESC
             LIMIT 10`,
            [userId]
        );

        return result.rows;
    },

    async getById(
        id: string,
        userId: string,
        role: string
    ) {
        const result = await pool.query(
            `SELECT pr.*
             FROM prescriptions pr
             JOIN patients p ON p.id = pr.patient_id
             WHERE pr.id = $1
             AND (
                 ($3 = 'patient' AND p.user_id = $2)
                 OR
                 ($3 = 'doctor' AND EXISTS (
                     SELECT 1
                     FROM appointment_prescriptions ap
                     JOIN appointments a
                         ON a.id = ap.appointment_id
                     JOIN doctors d
                         ON d.id = a.doctor_id
                     WHERE ap.prescription_id = pr.id
                     AND d.user_id = $2
                     AND a.patients_id = pr.patient_id
                 ))
             )`,
            [id, userId, role]
        );

        if (!result.rowCount) {
            throw new AppError(
                "Prescription not found", 404
            );
        }

        return result.rows[0];
    },


    async retry(id: string, userId: string) {
        const result = await pool.query(
            `UPDATE prescriptions pr
             SET status = 'PENDING',
                 attempts = 0,
                 error_message = NULL,
                 ai_summary = NULL,
                 updated_at = NOW()
             FROM patients p
             WHERE pr.patient_id = p.id
             AND p.user_id = $2
             AND pr.id = $1
             AND pr.status = 'FAILED'
             RETURNING pr.id, pr.status`,
            [id, userId]
        );

        if (!result.rowCount) {
            await this.getById(id, userId, "patient");

            throw new AppError(
                "Only failed prescriptions can be retried",
                409
            );
        }

        return result.rows[0];
    },

    async remove(id: string, userId: string) {
        const result = await pool.query(
            `DELETE FROM prescriptions pr
             USING patients p
             WHERE pr.patient_id = p.id
             AND p.user_id = $2
             AND pr.id = $1
             RETURNING pr.storage_path`,
            [id, userId]
        );

        if (!result.rowCount) {
            throw new AppError(
                "Prescription not found", 404
            );
        }

        return result.rows[0].storage_path as string;
    },

    async getByAppointment(
        appointmentId: string,
        userId: string,
        role: string
    ) {
        const appointment = await pool.query(
            `SELECT a.id
             FROM appointments a
             JOIN patients p
                 ON p.id = a.patients_id
             JOIN doctors d
                 ON d.id = a.doctor_id
             WHERE a.id = $1
             AND (
                 ($3 = 'patient' AND p.user_id = $2)
                 OR
                 ($3 = 'doctor' AND d.user_id = $2)
             )`,
            [appointmentId, userId, role]
        );

        if (!appointment.rowCount) {
            throw new AppError(
                "Appointment not found", 404
            );
        }

        const result = await pool.query(
            `SELECT pr.id,
                    pr.title,
                    pr.prescription_date,
                    pr.original_filename,
                    pr.mime_type,
                    pr.file_size,
                    pr.status,
                    pr.ai_summary,
                    pr.created_at
             FROM appointment_prescriptions ap
             JOIN prescriptions pr
                 ON pr.id = ap.prescription_id
             JOIN appointments a
                 ON a.id = ap.appointment_id
             JOIN patients p
                 ON p.id = a.patients_id
             JOIN doctors d
                 ON d.id = a.doctor_id
             WHERE ap.appointment_id = $1
             AND pr.patient_id = a.patients_id
             AND (
                 ($3 = 'patient' AND p.user_id = $2)
                 OR
                 ($3 = 'doctor' AND d.user_id = $2)
             )
             ORDER BY pr.created_at DESC
             LIMIT 10`,
            [appointmentId, userId, role]
        );

        return result.rows;
    },

    async attach(
        appointmentId: string,
        prescriptionId: string,
        userId: string
    ) {
        const result = await pool.query(
            `INSERT INTO appointment_prescriptions (
                appointment_id, prescription_id
             )
             SELECT a.id, pr.id
             FROM appointments a
             JOIN patients p
                 ON p.id = a.patients_id
             JOIN prescriptions pr
                 ON pr.patient_id = p.id
             WHERE a.id = $1
             AND pr.id = $2
             AND p.user_id = $3
             AND a.status = 'BOOKED'
             ON CONFLICT (
                 appointment_id, prescription_id
             )
             DO UPDATE SET
                 prescription_id = EXCLUDED.prescription_id
             RETURNING *`,
            [appointmentId, prescriptionId, userId]
        );

        if (!result.rowCount) {
            throw new AppError(
                "Appointment or prescription not found",
                404
            );
        }

        return result.rows[0];
    }
};