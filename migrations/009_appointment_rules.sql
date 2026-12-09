
BEGIN;

ALTER TABLE appointments
DROP CONSTRAINT IF EXISTS appointments_status_check;

DROP INDEX IF EXISTS idx_unique_active_booking;

UPDATE appointments
SET status = CASE
    WHEN status IN ('pending', 'confirmed') THEN 'BOOKED'
    WHEN status = 'completed' THEN 'COMPLETED'
    WHEN status = 'cancelled' THEN 'CANCELLED'
    ELSE status
END;

ALTER TABLE appointments
ALTER COLUMN status SET DEFAULT 'BOOKED';

ALTER TABLE appointments
ADD CONSTRAINT appointments_status_check
CHECK (
    status IN (
        'BOOKED',
        'COMPLETED',
        'CANCELLED',
        'NO_SHOW'
    )
);

CREATE UNIQUE INDEX idx_unique_active_booking
ON appointments (
    doctor_id,
    appointments_date,
    appointments_time
)
WHERE status <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS idx_patient_upcoming
ON appointments (
    patients_id,
    appointments_date,
    appointments_time
)
WHERE status = 'BOOKED';

COMMIT;
