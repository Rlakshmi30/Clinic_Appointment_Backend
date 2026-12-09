import { pool } from "../config/database";
export const dashboardRepository = {
    async getAdminDashboard() {
        const result = await pool.query(`
            SELECT
            (SELECT COUNT(*) FROM patients):: int 
            AS total_patients,
            (SELECT COUNT(*) FROM doctors):: int 
            AS total_doctors,
            COUNT(*)::int AS total_appointments,
            COUNT(*) FILTER(
            WHERE status = 'BOOKED'
            )::int AS pending_appointments,
            COUNT(*) FILTER(
            WHERE status = 'BOOKED'
            )::int AS confirmed_appointments,
            COUNT(*) FILTER(
            WHERE status = 'COMPLETED'
            )::int AS completed_appointments,
            COUNT(*) FILTER(
            WHERE status = 'CANCELLED'
            )::int AS cancelled_appointments
        FROM appointments
    `)
    return result.rows[0];
    },
    async getDoctorDashboard(userId: string) {
        const result = await pool.query(`
            SELECT
            COUNT(*)::int AS total_appointments,
            COUNT(*) FILTER(
            WHERE (a.scheduled_at AT TIME ZONE 'Asia/Kolkata')::date =
                  (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            AND a.status IN ('BOOKED')
            )::int AS today_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'BOOKED'
            )::int AS pending_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'BOOKED'
            )::int AS confirmed_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'COMPLETED'
            )::int AS completed_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'CANCELLED'
            )::int AS cancelled_appointments
            FROM appointments a
            JOIN doctors d ON a.doctor_id = d.id
            WHERE d.user_id = $1
            `, [userId]);
            return result.rows[0];
    },
    async getPatientDashboard(userId: string) {
        const result = await pool.query(`
            SELECT
                COUNT(*)::int AS total_appointments,
                COUNT(*) FILTER(
                WHERE a.scheduled_at >= date_trunc('day', NOW(), 'Asia/Kolkata')
                AND a.status IN ('BOOKED')
                )::int AS upcoming_appointments,
                COUNT(*) FILTER(
            WHERE a.status = 'BOOKED'
            )::int AS pending_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'BOOKED'
            )::int AS confirmed_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'COMPLETED'
            )::int AS completed_appointments,
            COUNT(*) FILTER(
            WHERE a.status = 'CANCELLED'
            )::int AS cancelled_appointments
            FROM appointments a
            JOIN patients p ON a.patients_id = p.id
            WHERE p.user_id = $1
            `, [userId]);
            return result.rows[0];
    }
};