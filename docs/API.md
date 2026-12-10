# ClinicCare HTTP API

Base path is `/api/v1`. Successful JSON responses wrap resource payloads in `data`. Common error statuses are HTTP 400 for invalid input, 401 for missing or invalid authentication, 403 for role restrictions, 404 for unknown or inaccessible resources, and 409 for conflicts. Error responses may include `error.code` and `error.message`.

Send the access token as `Authorization: Bearer <accessToken>`. Login and refresh return a short-lived access token and set a scoped HttpOnly refresh cookie. A doctor with `mustChangePassword: true` can inspect their session, change their password, or log out before using clinic routes.

| Method and path | Access | Input or behavior |
| --- | --- | --- |
| GET `/health` | Public | Service and database health |
| POST `/auth/register` | Public | `name`, `email`, `phone`, `password`; creates a patient |
| POST `/auth/login` | Public | `email`, `password` |
| POST `/auth/refresh`, POST `/auth/logout` | Refresh cookie | Rotate or revoke the refresh session |
| GET `/auth/me` | Signed in | Current user and password-setup state |
| PATCH `/auth/password` | Signed in | `currentPassword`, `newPassword`; invalidates older tokens |
| GET `/dashboard` | Signed in | Role-specific counts |
| GET `/doctors` | Signed in | `search`, `specialization`, `sort`, `page`, `limit` |
| GET `/doctors/specializations`, GET `/doctors/:id` | Signed in | Specialization list or doctor details |
| GET `/doctors/:id/slots` | Signed in | Available date and time groups |
| POST `/doctors` | Admin | `name`, `email`, `password`, `phone`, `specialization`, `licenseNumber`, `consultationFee`, `experienceYears`, `slotDuration`, optional `bio` |
| PATCH `/doctors/:id/deactivate` | Admin | Deactivate a doctor |
| PUT `/doctors/:id/working-hours` | That doctor or admin | `hours` with `weekday` (0–6), `startTime` and `endTime` |
| GET, POST `/doctors/:id/leaves` | That doctor or admin | List leaves or create with `startDate`, `endDate`, optional `reason` |
| DELETE `/doctors/:id/leaves/:leaveId` | That doctor or admin | Remove the specified leave |
| GET `/appointments`, GET `/appointments/:id` | Patient owner, assigned doctor, admin | Lists take `page` and `limit` |
| POST `/appointments` | Patient | `doctorId`, `date`, `time`, `reason`, optional `prescriptionIds` |
| PATCH `/appointments/:id/reschedule` | Patient owner | `currentDate`, `currentTime`, `date`, `time`; compares the old slot and changes the existing record atomically |
| PATCH `/appointments/:id/status` | Authorized role | `status` of `CANCELLED`, `COMPLETED` or `NO_SHOW`; reason required for staff cancellation; assigned doctor controls completion and no-show |
| GET `/consultations/:appointmentId` | Patient owner or assigned doctor | Current consultation notes |
| PUT `/consultations/:appointmentId` | Assigned doctor | `diagnosis`, optional `prescriptionText` and `followUpAdvice` |
| GET, POST `/prescriptions` | Patient | List or upload a multipart `file` (PDF/JPG/PNG up to 5 MB), optional `title` and `prescriptionDate` |
| GET `/prescriptions/:id`, GET `/prescriptions/:id/download` | Owner or doctor with an attachment | Summary with disclaimer or private original file |
| GET `/prescriptions/appointment/:appointmentId` | Patient owner or assigned doctor | Attached prescriptions |
| POST `/prescriptions/attach/:appointmentId` | Patient owner | `prescriptionId` owned by the patient |
| DELETE `/prescriptions/:id` | Owner | Remove a stored prescription |
| POST `/prescriptions/:id/retry` | Patient owner | Requeue a failed analysis; returns HTTP 202 |
| GET `/reports/monthly` | Admin | `month` in YYYY-MM format |

Appointment dates use YYYY-MM-DD and times use 24-hour HH:mm in IST. Patients can cancel or reschedule a booked visit at least two hours before its start. Bookings are subject to working hours, doctor leave, slot conflicts and patient booking limits. Prescription analysis states are `PENDING`, `PROCESSING`, `DONE` and `FAILED`. An owner can still download a valid original if its AI analysis fails.

## Additional appointment and prescription behavior

Future booked appointments outside the doctor's updated working hours
include an outside_working_hours flag.

Failed prescription analyses can be retried by their patient owner.
Only FAILED records are eligible. Retrying does not reset the patient's
daily analysis quota.
