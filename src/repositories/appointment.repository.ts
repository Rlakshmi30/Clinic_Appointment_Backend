
import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

export const appointmentRepository = {

    async create(
    userId: string,
    doctorId: string,
    date: string,
    time: string,
    reason: string,
    prescriptionIds: string[] = []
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
                    "Patient not found", 404,
                    "PATIENT_NOT_FOUND"
                );
            }

const patientId = patient.rows[0].id;

            const doctor = await client.query(
                `SELECT id, slot_duration
                 FROM doctors
                 WHERE id = $1
                 AND is_active = TRUE
                 FOR UPDATE`,
                [doctorId]
            );

            if (!doctor.rowCount) {
                throw new AppError(
                    "Doctor not available", 404,
                    "DOCTOR_NOT_AVAILABLE"
                );
            }

            const duration = doctor.rows[0].slot_duration;

            const dateCheck = await client.query(
                `SELECT
                    ($1::date + $2::time >
                    NOW() AT TIME ZONE 'Asia/Kolkata')
                    AS is_future,

                    ($1::date <=
                    (NOW() AT TIME ZONE
                    'Asia/Kolkata')::date + 30)
                    AS within_limit`,
                [date, time]
            );

            if (
                !dateCheck.rows[0].is_future ||
                !dateCheck.rows[0].within_limit
            ) {
                throw new AppError(
                    "Booking must be within the next 30 days",
                    400, "INVALID_BOOKING_DATE"
                );
            }

            const workingHours = await client.query(
                `SELECT id
                 FROM doctor_working_hours
                 WHERE doctor_id = $1
                 AND weekday =
                     EXTRACT(DOW FROM $2::date)::integer
                 AND $3::time >= start_time
                 AND $2::date + $3::time
                     + make_interval(mins => $4::integer)
                     <= $2::date + end_time
                 AND MOD(
                     EXTRACT(EPOCH FROM
                         ($3::time - start_time))::integer,
                     $4::integer * 60
                 ) = 0`,
                [doctorId, date, time, duration]
            );

            if (!workingHours.rowCount) {
                throw new AppError(
                    "Invalid appointment slot",
                    400, "INVALID_SLOT"
                );
            }

            const leave = await client.query(
                `SELECT id FROM doctor_leaves
                 WHERE doctor_id = $1
                 AND $2::date BETWEEN start_date
                                  AND end_date`,
                [doctorId, date]
            );

            if (leave.rowCount) {
                throw new AppError(
                    "Doctor is on leave",
                    409, "DOCTOR_ON_LEAVE"
                );
            }

            const existing = await client.query(
                `SELECT id FROM appointments
                 WHERE doctor_id = $1
                 AND appointments_date = $2
                 AND status <> 'CANCELLED'
                 AND appointments_date + appointments_time
                     < $2::date + $3::time
                       + make_interval(mins => $4::integer)
                 AND appointments_date + appointments_time
                     + make_interval(mins => $4::integer)
                     > $2::date + $3::time`,
                [doctorId, date, time, duration]
            );

            if (existing.rowCount) {
                throw new AppError(
                    "Appointment slot already booked",
                    409, "SLOT_ALREADY_BOOKED"
                );
            }

            const sameDay = await client.query(
                `SELECT id FROM appointments
                 WHERE patients_id = $1
                 AND doctor_id = $2
                 AND appointments_date = $3
                 AND status = 'BOOKED'`,
                [patientId, doctorId, date]
            );

            if (sameDay.rowCount) {
                throw new AppError(
                    "Only one active appointment per doctor per day",
                    409, "DAILY_BOOKING_LIMIT"
                );
            }

            const upcoming = await client.query(
                `SELECT COUNT(*)::integer AS total
                 FROM appointments
                 WHERE patients_id = $1
                 AND status = 'BOOKED'
                 AND appointments_date + appointments_time
                     > NOW() AT TIME ZONE 'Asia/Kolkata'`,
                [patientId]
            );

            if (upcoming.rows[0].total >= 3) {
                throw new AppError(
                    "Maximum three upcoming appointments allowed",
                    409, "BOOKING_LIMIT_REACHED"
                );
            }

            const overlap = await client.query(
                `SELECT a.id
                 FROM appointments a
                 JOIN doctors d ON d.id = a.doctor_id
                 WHERE a.patients_id = $1
                 AND a.status = 'BOOKED'
                 AND a.appointments_date = $2
                 AND a.appointments_date + a.appointments_time
                     < $2::date + $3::time
                       + make_interval(mins => $4::integer)
                 AND a.appointments_date + a.appointments_time
                     + make_interval(mins => d.slot_duration)
                     > $2::date + $3::time`,
                [patientId, date, time, duration]
            );

            if (overlap.rowCount) {
                throw new AppError(
                    "You already have an overlapping appointment",
                    409, "PATIENT_SLOT_CONFLICT"
                );
            }

            const result = await client.query(
                `INSERT INTO appointments (
                    patients_id,
                    doctor_id,
                    appointments_date,
                    appointments_time,
                    reason,
                    status
                 )
                 VALUES ($1,$2,$3,$4,$5,'BOOKED')
                 RETURNING *`,
                [patientId, doctorId, date, time, reason]
            );

            await client.query("COMMIT");

            return result.rows[0];

        } catch (error) {
            await client.query("ROLLBACK");

            if (
                typeof error === "object" &&
                error !== null &&
                "code" in error &&
                error.code === "23505"
            ) {
                throw new AppError(
                    "Appointment slot already booked",
                    409, "SLOT_ALREADY_BOOKED"
                );
            }

            throw error;

        } finally {
            client.release();
        }
    },

    async getAll(
        userId: string,
        role: string,
        page = 1,
        limit = 50
    ) {
        const result = await pool.query(
            `SELECT a.*,
                    pu.name AS patient_name,
                    du.name AS doctor_name,
                    d.specialization
             FROM appointments a
             JOIN patients p ON a.patients_id = p.id
             JOIN doctors d ON a.doctor_id = d.id
             JOIN users pu ON p.user_id = pu.id
             JOIN users du ON d.user_id = du.id
             WHERE (
                 $2 = 'admin'
                 OR ($2 = 'patient' AND p.user_id = $1)
                 OR ($2 = 'doctor' AND d.user_id = $1)
             )
             ORDER BY a.appointments_date DESC,
                      a.appointments_time DESC
             LIMIT $3 OFFSET $4`,
            [userId, role, limit, (page - 1) * limit]
        );

        return result.rows;
    },

    async getById(
        id: string,
        userId: string,
        role: string
    ) {
        const result = await pool.query(
            `SELECT a.*,
                    pu.name AS patient_name,
                    du.name AS doctor_name,
                    d.specialization
             FROM appointments a
             JOIN patients p ON a.patients_id = p.id
             JOIN doctors d ON a.doctor_id = d.id
             JOIN users pu ON p.user_id = pu.id
             JOIN users du ON d.user_id = du.id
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

    async updateStatus(
        id: string,
        userId: string,
        role: string,
        status: string,
        reason?: string
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const result = await client.query(
                `SELECT a.*,
                    (
                        a.appointments_date + a.appointments_time
                        <= NOW() AT TIME ZONE 'Asia/Kolkata'
                    ) AS has_started,
                    (
                        a.appointments_date + a.appointments_time
                        >= (NOW() AT TIME ZONE 'Asia/Kolkata')
                           + INTERVAL '2 hours'
                    ) AS can_cancel
                 FROM appointments a
                 JOIN patients p ON a.patients_id = p.id
                 JOIN doctors d ON a.doctor_id = d.id
                 WHERE a.id = $1
                 AND (
                     $3 = 'admin'
                     OR ($3 = 'patient' AND p.user_id = $2)
                     OR ($3 = 'doctor' AND d.user_id = $2)
                 )
                 FOR UPDATE OF a`,
                [id, userId, role]
            );

            if (!result.rowCount) {
                throw new AppError(
                    "Appointment not found", 404,
                    "APPOINTMENT_NOT_FOUND"
                );
            }

            const appointment = result.rows[0];

            if (
                appointment.status !== "BOOKED" ||
                !["COMPLETED", "CANCELLED", "NO_SHOW"]
                    .includes(status)
            ) {
                throw new AppError(
                    "Invalid status transition",
                    409, "INVALID_STATUS_TRANSITION"
                );
            }

            if (status === "CANCELLED") {

                if (
                    role === "patient" &&
                    !appointment.can_cancel
                ) {
                    throw new AppError(
                        "Cancel at least two hours before appointment",
                        409, "CANCELLATION_WINDOW_CLOSED"
                    );
                }

                if (
                    role !== "patient" &&
                    !reason?.trim()
                ) {
                    throw new AppError(
                        "Cancellation reason is required",
                        400, "REASON_REQUIRED"
                    );
                }

            } else {

                if (role !== "doctor") {
                    throw new AppError(
                        "Only the assigned doctor can update this status",
                        403, "FORBIDDEN"
                    );
                }

                if (!appointment.has_started) {
                    throw new AppError(
                        "Appointment has not started",
                        409, "APPOINTMENT_NOT_STARTED"
                    );
                }
            }

            const updated = await client.query(
                `UPDATE appointments
                 SET status = $2,
                     updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [id, status]
            );

            await client.query(
                `INSERT INTO appointment_status_history (
                    appointment_id,
                    old_status,
                    new_status,
                    changed_by,
                    reason
                 )
                 VALUES ($1,$2,$3,$4,$5)`,
                [
                    id,
                    appointment.status,
                    status,
                    userId,
                    reason ?? null
                ]
            );

            await client.query("COMMIT");

            return updated.rows[0];

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;

        } finally {
            client.release();
        }
    }
};
