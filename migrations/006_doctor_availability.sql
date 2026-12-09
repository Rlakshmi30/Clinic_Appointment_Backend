
BEGIN;

CREATE TABLE IF NOT EXISTS specializations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL
);

INSERT INTO specializations (name)
VALUES
    ('Cardiology'),
    ('Neurology'),
    ('Dermatology')
ON CONFLICT (name) DO NOTHING;

INSERT INTO specializations (name)
SELECT DISTINCT specialization FROM doctors
ON CONFLICT (name) DO NOTHING;

ALTER TABLE doctors
ADD COLUMN IF NOT EXISTS specialization_id UUID
REFERENCES specializations(id);

UPDATE doctors d
SET specialization_id = s.id
FROM specializations s
WHERE d.specialization = s.name;

ALTER TABLE doctors
ADD COLUMN IF NOT EXISTS slot_duration INTEGER
NOT NULL DEFAULT 30
CHECK (slot_duration IN (15, 20, 30));

CREATE TABLE IF NOT EXISTS doctor_working_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID NOT NULL
        REFERENCES doctors(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL
        CHECK (weekday BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    CHECK (end_time > start_time),
    UNIQUE (doctor_id, weekday, start_time, end_time)
);

CREATE TABLE IF NOT EXISTS doctor_leaves (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID NOT NULL
        REFERENCES doctors(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT,
    CHECK (end_date >= start_date),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_working_hours_doctor
ON doctor_working_hours(doctor_id, weekday);

CREATE INDEX IF NOT EXISTS idx_doctor_leaves_dates
ON doctor_leaves(doctor_id, start_date, end_date);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_booking
ON appointments(doctor_id, appointments_date, appointments_time)
WHERE status <> 'cancelled';

COMMIT;
