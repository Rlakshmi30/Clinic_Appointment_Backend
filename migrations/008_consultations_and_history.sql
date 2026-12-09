
BEGIN;

CREATE TABLE IF NOT EXISTS consultation_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    appointment_id UUID UNIQUE NOT NULL
        REFERENCES appointments(id) ON DELETE CASCADE,

    doctor_id UUID NOT NULL
        REFERENCES doctors(id),

    diagnosis TEXT NOT NULL,
    prescription_text TEXT,
    follow_up_advice TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointment_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    appointment_id UUID NOT NULL
        REFERENCES appointments(id) ON DELETE CASCADE,

    old_status VARCHAR(20) NOT NULL,
    new_status VARCHAR(20) NOT NULL,

    changed_by UUID NOT NULL
        REFERENCES users(id),

    reason TEXT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointment_history
ON appointment_status_history(appointment_id);

COMMIT;


