
import { pool } from "../config/database";
import { AppError } from "../utils/app-error";

export interface CreateDoctorRecord {
    name: string;
    email: string;
    passwordHash: string;
    specialization: string;
    licenseNumber: string;
    consultationFee: number;
    experienceYears: number;
    slotDuration: number;
    bio?: string;
}

export interface DoctorFilters {
    search?: string;
    specialization?: string;
    sort?: string;
    page?: number;
    limit?: number;
}

export const createDoctorRecord = async (
    doctor: CreateDoctorRecord
) => {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const specialization = await client.query(
            `SELECT id, name FROM specializations
             WHERE LOWER(name) = LOWER($1)`,
            [doctor.specialization]
        );

        if (!specialization.rowCount) {
            throw new AppError(
                "Invalid specialization",
                400,
                "INVALID_SPECIALIZATION"
            );
        }

        const spec = specialization.rows[0];

        const userResult = await client.query(
            `INSERT INTO users (
                name, email, password_hash, role, must_change_password
             )
             VALUES ($1, LOWER($2), $3, 'doctor', TRUE)
             RETURNING id, name, email, role`,
            [
                doctor.name,
                doctor.email,
                doctor.passwordHash
            ]
        );

        const user = userResult.rows[0];

        const result = await client.query(
            `INSERT INTO doctors (
                user_id,
                specialization,
                specialization_id,
                license_number,
                consultation_fee_paise,
                experience_years,
                bio,
                slot_duration
             )
             VALUES ($1,$2,$3,$4,($5::numeric(10,2) * 100)::bigint,$6,$7,$8)
             RETURNING id, user_id, specialization, specialization_id, license_number,
                       ROUND(consultation_fee_paise / 100.00, 2) AS consultation_fee,
                       experience_years, bio, is_active, created_at, updated_at, slot_duration`,
            [
                user.id,
                spec.name,
                spec.id,
                doctor.licenseNumber,
                doctor.consultationFee,
                doctor.experienceYears,
                doctor.bio ?? null,
                doctor.slotDuration
            ]
        );

        await client.query("COMMIT");

        return {
            ...result.rows[0],
            name: user.name,
            email: user.email,
            role: user.role
        };

    } catch (error) {
        await client.query("ROLLBACK");

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            throw new AppError(
                "Email or license number already exists",
                409,
                "DUPLICATE_DOCTOR"
            );
        }

        throw error;
    } finally {
        client.release();
    }
};

export const getAllDoctors = async (
    filters: DoctorFilters = {}
) => {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;

    const sorting: Record<string, string> = {
        name: "u.name ASC",
        fee_asc: "d.consultation_fee_paise ASC",
        fee_desc: "d.consultation_fee_paise DESC",
        experience_asc: "d.experience_years ASC",
        experience_desc: "d.experience_years DESC"
    };

    const orderBy =
        sorting[filters.sort ?? "name"] ??
        sorting.name;

    const conditions = `
        FROM doctors d
        JOIN users u ON u.id = d.user_id
        WHERE d.is_active = TRUE
        AND (
            $1::text IS NULL
            OR u.name ILIKE '%' || $1 || '%'
            OR d.specialization ILIKE '%' || $1 || '%'
        )
        AND (
            $2::text IS NULL
            OR LOWER(d.specialization) = LOWER($2)
        )
    `;

    const values = [
        filters.search || null,
        filters.specialization || null
    ];

    const [result, count] = await Promise.all([
        pool.query(
            `SELECT
                d.id,
                u.name,
                u.email,
                d.specialization,
                d.license_number,
                ROUND(d.consultation_fee_paise / 100.00, 2) AS consultation_fee,
                d.experience_years,
                d.bio,
                d.slot_duration
             ${conditions}
             ORDER BY ${orderBy}, d.id
             LIMIT $3 OFFSET $4`,
            [
                ...values,
                limit,
                (page - 1) * limit
            ]
        ),

        pool.query(
            `SELECT COUNT(*)::integer AS total
             ${conditions}`,
            values
        )
    ]);

    const total = count.rows[0].total;

    return {
        doctors: result.rows,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

export const deactivateDoctor = async (
    doctorId: string
) => {
    const result = await pool.query(
        `UPDATE doctors
         SET is_active = FALSE,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, is_active`,
        [doctorId]
    );

    if (!result.rowCount) {
        throw new AppError(
            "Doctor not found", 404
        );
    }

    return result.rows[0];
};

export const getSpecializations = async () => {
    const result = await pool.query(
        `SELECT id, name
         FROM specializations
         ORDER BY name`
    );

    return result.rows;
};
