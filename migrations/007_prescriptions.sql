
BEGIN;

CREATE TABLE IF NOT EXISTS prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    patient_id UUID NOT NULL
        REFERENCES patients(id) ON DELETE CASCADE,

    title VARCHAR(200),
    prescription_date DATE,

    original_filename TEXT NOT NULL,
    storage_path TEXT UNIQUE NOT NULL,
    mime_type VARCHAR(100) NOT NULL
        CHECK (mime_type IN (
            'image/jpeg',
            'image/png',
            'application/pdf'
        )),

    file_size INTEGER NOT NULL
        CHECK (file_size > 0 AND file_size <= 5242880),

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'PROCESSING',
            'DONE',
            'FAILED'
        )),

    ai_summary JSONB,
    raw_llm_response TEXT,
    model_name TEXT,
    prompt_version TEXT,
    error_message TEXT,

    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointment_prescriptions (
    appointment_id UUID NOT NULL
        REFERENCES appointments(id) ON DELETE CASCADE,

    prescription_id UUID NOT NULL
        REFERENCES prescriptions(id) ON DELETE CASCADE,

    PRIMARY KEY (appointment_id, prescription_id)
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient
ON prescriptions(patient_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_status
ON prescriptions(status, created_at);

COMMIT;
