
import "dotenv/config";
import bcrypt from "bcrypt";
import { pool } from "../src/config/database";

async function seed() {
    const password = process.env.SEED_PASSWORD;

    if (!password || password.length < 12) {
        throw new Error(
            "Set SEED_PASSWORD with at least 12 characters"
        );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const doctors = [
            ["Dr. Ananya Sharma", "Cardiology", 500, 8],
            ["Dr. Rahul Mehta", "Neurology", 700, 12],
            ["Dr. Priya Singh", "Dermatology", 400, 5],
            ["Dr. Arjun Das", "Cardiology", 800, 15],
            ["Dr. Neha Verma", "Neurology", 600, 9]
        ] as const;

        const doctorIds: string[] = [];
        const patientIds: string[] = [];

        for (let i = 0; i < doctors.length; i++) {

            const [name, specialization, fee, experience] =
                doctors[i];

            const email =
                `demo.doctor${i + 1}@example.com`;

            const user = await client.query(
                `INSERT INTO users (
                    name, email, password_hash, role
                 )
                 VALUES ($1,$2,$3,'doctor')
                 ON CONFLICT (email)
                 DO UPDATE SET
                    password_hash = EXCLUDED.password_hash
                 WHERE users.role = 'doctor'
                 RETURNING id`,
                [name, email, passwordHash]
            );

            const spec = await client.query(
                `SELECT id FROM specializations
                 WHERE name = $1`,
                [specialization]
            );

            const doctor = await client.query(
                `INSERT INTO doctors (
                    user_id,
                    specialization,
                    specialization_id,
                    license_number,
                    consultation_fee_paise,
                    experience_years,
                    slot_duration,
                    bio
                 )
                 VALUES ($1,$2,$3,$4,$5,$6,30,$7)
                 ON CONFLICT (user_id)
                 DO UPDATE SET is_active = TRUE
                 RETURNING id`,
                [
                    user.rows[0].id,
                    specialization,
                    spec.rows[0].id,
                    `DEMO-MED-${i + 1}`,
                    fee * 100,
                    experience,
                    "Synthetic demo doctor profile"
                ]
            );

            const doctorId = doctor.rows[0].id;

            doctorIds.push(doctorId);

            await client.query(
                `INSERT INTO doctor_working_hours (
                    doctor_id,
                    weekday,
                    start_time,
                    end_time
                 )
                 SELECT $1, day, s.start_time, s.end_time
                 FROM generate_series(1,6) AS g(day)
                 CROSS JOIN (
                    VALUES
                        ('09:00'::time,'13:00'::time),
                        ('16:00'::time,'20:00'::time)
                 ) AS s(start_time,end_time)
                 ON CONFLICT DO NOTHING`,
                [doctorId]
            );
        }

        for (let i = 1; i <= 10; i++) {

            const user = await client.query(
                `INSERT INTO users (
                    name, email, password_hash, role
                 )
                 VALUES ($1,$2,$3,'patient')
                 ON CONFLICT (email)
                 DO UPDATE SET
                    password_hash = EXCLUDED.password_hash
                 WHERE users.role = 'patient'
                 RETURNING id`,
                [
                    `Demo Patient ${i}`,
                    `demo.patient${i}@example.com`,
                    passwordHash
                ]
            );

            const patient = await client.query(
                `INSERT INTO patients (user_id, phone)
                 VALUES ($1, $2)
                 ON CONFLICT (user_id)
                 DO UPDATE SET updated_at = NOW()
                 RETURNING id`,
                [user.rows[0].id, `900000${String(i).padStart(4, "0")}`]
            );

            patientIds.push(patient.rows[0].id);
        }

        for (let i = 0; i < 50; i++) {

            const doctorId =
                doctorIds[i % doctorIds.length];

            const patientId =
                patientIds[i % patientIds.length];

            const status =
                ["COMPLETED", "CANCELLED", "NO_SHOW"][i % 3];

            await client.query(
                `INSERT INTO appointments (
                    patients_id,
                    doctor_id,
                    scheduled_at,
                    reason,
                    status
                 )
                 SELECT
                    $1,
                    $2,
                    (((NOW() AT TIME ZONE 'Asia/Kolkata')::date - $3::integer)
                        + '10:00'::time) AT TIME ZONE 'Asia/Kolkata',
                    $4,
                    $5
                 WHERE NOT EXISTS (
                    SELECT 1 FROM appointments
                    WHERE patients_id = $1
                    AND doctor_id = $2
                    AND reason = $4
                 )
                 ON CONFLICT DO NOTHING`,
                [
                    patientId,
                    doctorId,
                    Math.floor(i / 5) + 1,
                    `Synthetic demo appointment ${i + 1}`,
                    status
                ]
            );
        }

        await client.query("COMMIT");

        console.log("Demo seed completed successfully");

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}

seed().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
