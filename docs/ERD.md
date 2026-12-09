# ClinicCare database ERD

```mermaid
erDiagram
    USERS ||--o| PATIENTS : has_patient_profile
    USERS ||--o| DOCTORS : has_doctor_profile
    USERS ||--o{ REFRESH_TOKENS : owns
    USERS ||--o{ APPOINTMENT_STATUS_HISTORY : changes
    SPECIALIZATIONS ||--o{ DOCTORS : categorizes
    PATIENTS ||--o{ APPOINTMENTS : books
    DOCTORS ||--o{ APPOINTMENTS : attends
    DOCTORS ||--o{ DOCTOR_WORKING_HOURS : sets
    DOCTORS ||--o{ DOCTOR_LEAVES : takes
    APPOINTMENTS ||--o{ APPOINTMENT_STATUS_HISTORY : records
    APPOINTMENTS ||--o| CONSULTATION_NOTES : documents
    DOCTORS ||--o{ CONSULTATION_NOTES : writes
    PATIENTS ||--o{ PRESCRIPTIONS : owns
    APPOINTMENTS ||--o{ APPOINTMENT_PRESCRIPTIONS : includes
    PRESCRIPTIONS ||--o{ APPOINTMENT_PRESCRIPTIONS : links
    PATIENTS ||--o{ PRESCRIPTION_ANALYSIS_USAGE : consumes

    USERS {
        uuid id PK
        varchar email UK
        varchar role
        boolean must_change_password
        integer token_version
    }
    DOCTORS {
        uuid id PK
        uuid specialization_id FK
        bigint consultation_fee_paise
    }
    APPOINTMENTS {
        uuid id PK
        uuid patients_id FK
        uuid doctor_id FK
        timestamptz scheduled_at
        varchar status
    }
    PRESCRIPTIONS {
        uuid id PK
        uuid patient_id FK
        text storage_path UK
        varchar status
        integer attempts
        timestamptz analysis_lease_until
        jsonb ai_summary
    }
    PRESCRIPTION_ANALYSIS_USAGE {
        uuid patient_id PK,FK
        date analysis_day PK
        integer attempts
    }
    APPOINTMENT_PRESCRIPTIONS {
        uuid appointment_id PK,FK
        uuid prescription_id PK,FK
    }
```

The migrations are the schema source of truth. Appointments store an instant and the API projects it into IST. The analysis quota uses UTC calendar dates. Prescription files are stored in the private upload directory and referenced through an opaque storage key.
