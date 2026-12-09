
import { pool } from "../config/database";
import { AppError } from "../utils/app-error";
import type {
    WorkingHoursInput,
    LeaveInput
} from "../validators/availability.validators";

export const availabilityRepository = {

    async getDoctor(doctorId: string) {
        const result = await pool.query(
            `SELECT d.id, u.name, d.specialization,
                    ROUND(d.consultation_fee_paise / 100.00, 2) AS consultation_fee,
                    d.experience_years,
                    d.bio, d.slot_duration
             FROM doctors d
             JOIN users u ON u.id = d.user_id
             WHERE d.id = $1
             AND d.is_active = TRUE`,
            [doctorId]
        );

        if (!result.rows[0]) {
            throw new AppError(
                "Doctor not found", 404, "NOT_FOUND"
            );
        }

        return result.rows[0];
    },

    async getWorkingHours(doctorId: string) {
        const result = await pool.query(
            `SELECT id, weekday, start_time, end_time
             FROM doctor_working_hours
             WHERE doctor_id = $1
             ORDER BY weekday, start_time`,
            [doctorId]
        );

        return result.rows;
    },

    async setWorkingHours(
        doctorId: string,
        userId: string,
        role: string,
        data: WorkingHoursInput
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const doctor = await client.query(
                `SELECT id FROM doctors
                 WHERE id = $1
                 AND ($3 = 'admin' OR user_id = $2)
                 FOR UPDATE`,
                [doctorId, userId, role]
            );

            if (!doctor.rowCount) {
                throw new AppError(
                    "Doctor not found", 404, "NOT_FOUND"
                );
            }

            await client.query(
                `DELETE FROM doctor_working_hours
                 WHERE doctor_id = $1`,
                [doctorId]
            );

            for (const hour of data.hours) {
                await client.query(
                    `INSERT INTO doctor_working_hours
                     (doctor_id, weekday, start_time, end_time)
                     VALUES ($1, $2, $3, $4)`,
                    [
                        doctorId,
                        hour.weekday,
                        hour.startTime,
                        hour.endTime
                    ]
                );
            }

            await client.query("COMMIT");

            return data.hours;

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    async addLeave(
        doctorId: string,
        userId: string,
        role: string,
        data: LeaveInput
    ) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const doctor = await client.query(
                `SELECT id FROM doctors
                 WHERE id = $1
                 AND ($3 = 'admin' OR user_id = $2)
                 FOR UPDATE`,
                [doctorId, userId, role]
            );

            if (!doctor.rowCount) {
                throw new AppError(
                    "Doctor not found", 404, "NOT_FOUND"
                );
            }

            const conflicts = await client.query(
                `SELECT id,
                        (scheduled_at AT TIME ZONE 'Asia/Kolkata')::date AS appointments_date,
                        (scheduled_at AT TIME ZONE 'Asia/Kolkata')::time AS appointments_time,
                        status
                 FROM appointments
                 WHERE doctor_id = $1
                 AND scheduled_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Kolkata')
                 AND scheduled_at < (($3::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')
                 AND status IN ('BOOKED')`,
                [doctorId, data.startDate, data.endDate]
            );

            if (conflicts.rowCount) {
                await client.query("ROLLBACK");

                return {
                    conflict: true,
                    appointments: conflicts.rows
                };
            }

            const result = await client.query(
                `INSERT INTO doctor_leaves
                 (doctor_id, start_date, end_date, reason)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [
                    doctorId,
                    data.startDate,
                    data.endDate,
                    data.reason ?? null
                ]
            );

            await client.query("COMMIT");

            return {
                conflict: false,
                leave: result.rows[0]
            };

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    async getLeaves(
        doctorId: string,
        userId: string,
        role: string
    ) {
        const doctor = await pool.query(
            `SELECT id FROM doctors
             WHERE id = $1
             AND ($3 = 'admin' OR user_id = $2)`,
            [doctorId, userId, role]
        );

        if (!doctor.rowCount) {
            throw new AppError(
                "Doctor not found", 404, "NOT_FOUND"
            );
        }

        const result = await pool.query(
            `SELECT * FROM doctor_leaves
             WHERE doctor_id = $1
             ORDER BY start_date`,
            [doctorId]
        );

        return result.rows;
    },


    async removeLeave(doctorId: string, leaveId: string, userId: string, role: string) {
        const result = await pool.query(
            `WITH permitted_doctor AS MATERIALIZED (
                SELECT id FROM doctors
                WHERE id = $1 AND ($4 = 'admin' OR user_id = $3)
                FOR UPDATE
             )
             DELETE FROM doctor_leaves AS dl
             USING permitted_doctor
             WHERE dl.id = $2 AND dl.doctor_id = permitted_doctor.id
             RETURNING dl.id`,
            [doctorId, leaveId, userId, role]
        );
        if (!result.rowCount) throw new AppError("Leave not found", 404, "NOT_FOUND");
    },

    async getFreeSlots(doctorId: string) {
        await this.getDoctor(doctorId);

        const result = await pool.query(
            `WITH clinic_days AS (
                SELECT
                    (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                    + n AS day
                FROM generate_series(0, 13) AS g(n)
             ),
             candidate_slots AS (
                SELECT
                    cd.day,
                    gs.slot_start,
                    gs.slot_start AT TIME ZONE 'Asia/Kolkata' AS slot_instant,
                    d.slot_duration
                FROM clinic_days cd
                JOIN doctor_working_hours wh
                  ON wh.weekday =
                     EXTRACT(DOW FROM cd.day)::integer
                JOIN doctors d ON d.id = wh.doctor_id
                CROSS JOIN LATERAL generate_series(
                    cd.day + wh.start_time,
                    cd.day + wh.end_time
                        - make_interval(mins => d.slot_duration),
                    make_interval(mins => d.slot_duration)
                ) AS gs(slot_start)
                WHERE d.id = $1
                AND d.is_active = TRUE
             )
             SELECT
                TO_CHAR(cs.day, 'YYYY-MM-DD') AS date,
                TO_CHAR(cs.slot_start, 'HH24:MI') AS time,
                cs.slot_duration
             FROM candidate_slots cs
             WHERE cs.slot_instant > NOW()
             AND NOT EXISTS (
                SELECT 1 FROM doctor_leaves dl
                WHERE dl.doctor_id = $1
                AND cs.day BETWEEN dl.start_date
                               AND dl.end_date
             )
             AND NOT EXISTS (
                SELECT 1 FROM appointments a
                WHERE a.doctor_id = $1
                AND a.status <> 'CANCELLED'
                AND a.scheduled_at
                    < cs.slot_instant
                      + make_interval(mins => cs.slot_duration)
                AND a.scheduled_at > cs.slot_instant
                    - make_interval(mins => cs.slot_duration)
             )
             ORDER BY cs.day, cs.slot_start`,
            [doctorId]
        );

        return result.rows;
    }
};
