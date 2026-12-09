BEGIN;

ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS analysis_lease_until timestamptz;

CREATE TABLE IF NOT EXISTS prescription_analysis_usage (
    patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    analysis_day date NOT NULL,
    attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 20),
    PRIMARY KEY (patient_id, analysis_day)
);

CREATE INDEX IF NOT EXISTS idx_prescription_analysis_lease
    ON prescriptions (analysis_lease_until) WHERE status = 'PROCESSING';

COMMIT;
