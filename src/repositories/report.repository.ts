
import { pool } from "../config/database";

export const reportRepository = {

    async getMonthlyReport(month: string) {

        const startDate = `${month}-01`;

        const [summary, doctors, specializations] =
            await Promise.all([

                pool.query(
                    `SELECT
                        COUNT(*)::integer
                            AS total_appointments,

                        COUNT(*) FILTER (
                            WHERE a.status = 'BOOKED'
                        )::integer AS booked,

                        COUNT(*) FILTER (
                            WHERE a.status = 'COMPLETED'
                        )::integer AS completed,

                        COUNT(*) FILTER (
                            WHERE a.status = 'CANCELLED'
                        )::integer AS cancelled,

                        COUNT(*) FILTER (
                            WHERE a.status = 'NO_SHOW'
                        )::integer AS no_show,

                        COALESCE(
                            ROUND(
                                100.0 * COUNT(*) FILTER (
                                    WHERE a.status = 'CANCELLED'
                                ) / NULLIF(COUNT(*), 0), 2
                            ), 0
                        ) AS cancellation_rate,

                        COALESCE(
                            ROUND(
                                100.0 * COUNT(*) FILTER (
                                    WHERE a.status = 'NO_SHOW'
                                ) / NULLIF(COUNT(*), 0), 2
                            ), 0
                        ) AS no_show_rate,

                        COALESCE(
                            ROUND(SUM(d.consultation_fee_paise) FILTER (
                                WHERE a.status = 'COMPLETED'
                            ) / 100.00, 2),
                            0
                        ) AS estimated_revenue

                     FROM appointments a
                     JOIN doctors d ON d.id = a.doctor_id
                     WHERE a.scheduled_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Kolkata')
                     AND a.scheduled_at <
                         (($1::date + INTERVAL '1 month') AT TIME ZONE 'Asia/Kolkata')`,
                    [startDate]
                ),

                pool.query(
                    `SELECT
                        d.id AS doctor_id,
                        u.name AS doctor_name,
                        d.specialization,

                        COUNT(a.id)::integer
                            AS total_appointments,

                        COUNT(a.id) FILTER (
                            WHERE a.status = 'BOOKED'
                        )::integer AS booked,

                        COUNT(a.id) FILTER (
                            WHERE a.status = 'COMPLETED'
                        )::integer AS completed,

                        COUNT(a.id) FILTER (
                            WHERE a.status = 'CANCELLED'
                        )::integer AS cancelled,

                        COUNT(a.id) FILTER (
                            WHERE a.status = 'NO_SHOW'
                        )::integer AS no_show,

                        COALESCE(
                            ROUND(SUM(d.consultation_fee_paise) FILTER (
                                WHERE a.status = 'COMPLETED'
                            ) / 100.00, 2),
                            0
                        ) AS estimated_revenue

                     FROM doctors d
                     JOIN users u ON u.id = d.user_id

                     LEFT JOIN appointments a
                         ON a.doctor_id = d.id
                         AND a.scheduled_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Kolkata')
                         AND a.scheduled_at <
                             (($1::date + INTERVAL '1 month') AT TIME ZONE 'Asia/Kolkata')

                     GROUP BY d.id, u.name, d.specialization
                     ORDER BY total_appointments DESC`,
                    [startDate]
                ),

                pool.query(
                    `SELECT
                        d.specialization,
                        COUNT(a.id)::integer
                            AS total_appointments

                     FROM appointments a
                     JOIN doctors d ON d.id = a.doctor_id

                     WHERE a.scheduled_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Kolkata')
                     AND a.scheduled_at <
                         (($1::date + INTERVAL '1 month') AT TIME ZONE 'Asia/Kolkata')

                     GROUP BY d.specialization
                     ORDER BY total_appointments DESC
                     LIMIT 10`,
                    [startDate]
                )
            ]);

        return {
            month,
            summary: summary.rows[0],
            doctors: doctors.rows,
            topSpecializations: specializations.rows
        };
    }
};
