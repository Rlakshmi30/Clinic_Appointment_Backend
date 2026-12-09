BEGIN;

-- BIGINT covers the full NUMERIC(10,2) range after scaling.
ALTER TABLE doctors ALTER COLUMN consultation_fee DROP DEFAULT;
ALTER TABLE doctors
    ALTER COLUMN consultation_fee TYPE bigint USING (consultation_fee * 100)::bigint,
    ALTER COLUMN specialization_id SET NOT NULL;
ALTER TABLE doctors RENAME COLUMN consultation_fee TO consultation_fee_paise;
ALTER TABLE doctors
    ALTER COLUMN consultation_fee_paise SET DEFAULT 0,
    ADD CONSTRAINT doctors_consultation_fee_nonnegative CHECK (consultation_fee_paise >= 0);

LOCK TABLE appointments IN ACCESS EXCLUSIVE MODE;
ALTER TABLE appointments ADD COLUMN scheduled_at timestamptz;
UPDATE appointments
SET scheduled_at = (appointments_date + appointments_time) AT TIME ZONE 'Asia/Kolkata';
ALTER TABLE appointments ALTER COLUMN scheduled_at SET NOT NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM appointments
        WHERE (scheduled_at AT TIME ZONE 'Asia/Kolkata')::date IS DISTINCT FROM appointments_date
           OR (scheduled_at AT TIME ZONE 'Asia/Kolkata')::time IS DISTINCT FROM appointments_time
    ) THEN
        RAISE EXCEPTION 'An appointment cannot round-trip through Asia/Kolkata';
    END IF;
END
$$;

-- Keep the existing duplicate-booking predicate and patient lookup.
CREATE UNIQUE INDEX idx_active_booking_instant
    ON appointments (doctor_id, scheduled_at) WHERE status <> 'CANCELLED';
CREATE INDEX idx_patient_upcoming_instant
    ON appointments (patients_id, scheduled_at) WHERE status = 'BOOKED';
CREATE INDEX idx_appointments_doctor_scheduled ON appointments (doctor_id, scheduled_at);
ALTER TABLE appointments DROP COLUMN appointments_date, DROP COLUMN appointments_time;

-- Legacy audit columns were written using CURRENT_TIMESTAMP or NOW()
-- in UTC sessions. Interpret the existing wall-clock values explicitly.
ALTER TABLE users
    ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE patients
    ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE doctors
    ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';
ALTER TABLE appointments
    ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC',
    ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

COMMIT;
