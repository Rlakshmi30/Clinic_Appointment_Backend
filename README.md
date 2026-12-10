# ClinicCare backend

Express and PostgreSQL API for patient, doctor and admin workflows. The frontend uses this API through the same-origin Vite proxy.

- [HTTP API](docs/API.md)
- [Database ERD](docs/ERD.md)
- [Deployment and limitations](docs/OPERATIONS.md)

## Run locally

Use Node.js 22.12+ and PostgreSQL 16+. Run `npm ci`. Copy `.env.example` to `.env` and set the database credentials and two distinct JWT secrets of at least 32 characters. Generate independent local secrets with `openssl rand -hex 32`. The example database URL targets the DB-only Docker service on port 5433. For that service, run `docker compose up -d db` here.

A fresh Docker database runs the SQL migrations in order at initialization. For an existing database, apply only migrations it is missing, in order, after taking a backup. Start the API with `npm run dev`. For production builds, run `npm run build` and then `npm start`.

Registration creates patient accounts. Admins provision doctors, and new doctors must replace the temporary password on first login. Provision an initial admin through your authorized deployment process. The app has no default admin credentials.

## Verify

Run `npm run build` and `npm test`. To run the PostgreSQL integration suite, configure a **local** database user that can create its own schema, then run `npm run test:integration`. The suite uses a randomized schema and temporary file directory, and removes both at teardown. It exercises the real HTTP routers, database and file storage without changing clinic records or making paid provider calls.

## Migration 012

Migration 012 stores fees as integer paise and appointments as `TIMESTAMPTZ` instants. It interprets the original appointment date and time in `Asia/Kolkata` and aborts if the conversion cannot round-trip. The API still returns rupee amounts and IST appointment dates and times.

The timestamp audit found that `users`, `patients`, `doctors` and `appointments` generated their legacy `created_at` and `updated_at` values using `CURRENT_TIMESTAMP` defaults and `NOW()` writes. Development used `Etc/UTC` from PostgreSQL configuration, the application had no timezone override, and six near-registration refresh-token events agreed with the UTC interpretation. Migration 012 interprets these audit columns in UTC. Confirm the legacy writer timezone before applying the migration to a different database. Refresh-token, leave, prescription, consultation and status-history events already used `TIMESTAMPTZ`. Working hours and leave dates remain clinic calendar fields, and the prescription quota date remains a UTC calendar field.

All 12 migrations ran in order on an empty PostgreSQL database. A restored development copy passed the upgrade before development was migrated. Before-and-after checks matched the exact fees, IST appointments, event timestamps and related rows across 13 tables, including all 8 doctors and 56 appointments. Constraint checks rejected negative fees, missing specializations and duplicate active bookings.

## Availability and reporting performance

Measured on the local PostgreSQL 16.15 copy of development with 8 doctors and 56 appointments. For the SQL measurements, `ANALYZE` refreshed table statistics, then each repository query ran 11 times with `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)`. The plans below are from the median execution-time runs. The report used 2026-12, the busiest IST month in the copy (41 appointments). The per-doctor breakdown was the slowest report query by median execution time (per-doctor breakdown 0.071 ms, summary 0.042 ms, top specializations 0.037 ms).

The built API received 31 sequential authenticated loopback GET requests to `/api/v1/doctors/:id/slots` for the doctor with the most weekly slot capacity. Timings include authentication, database queries and reading and parsing the response body. The query considered 14 IST calendar days and returned 194 free slots across 12 dates with availability.

| HTTP sample | Time |
| --- | ---: |
| First request after API startup | 62.25 ms |
| Warm median (30 requests) | 5.45 ms |
| Warm p95 | 9.89 ms |
| Warm maximum | 11.66 ms |
| Assignment target | 300 ms |

<details>
<summary>14-day free-slot query plan</summary>

```text
Sort (actual time=1.220..1.230 rows=194 loops=1)
  Sort Key: ((((now() AT TIME ZONE 'Asia/Kolkata'::text))::date + g.n)), gs.slot_start
  Sort Method: quicksort  Memory: 37kB
  Buffers: shared hit=5
  ->  Nested Loop Anti Join (actual time=0.060..1.153 rows=194 loops=1)
        Join Filter: ((a.scheduled_at < ((gs.slot_start AT TIME ZONE 'Asia/Kolkata'::text) + make_interval(0, 0, 0, 0, 0, d.slot_duration, '0'::double precision))) AND (a.scheduled_at > ((gs.slot_start AT TIME ZONE 'Asia/Kolkata'::text) - make_interval(0, 0, 0, 0, 0, d.slot_duration, '0'::double precision))))
        Rows Removed by Join Filter: 1761
        Buffers: shared hit=5
        ->  Nested Loop (actual time=0.032..0.155 rows=196 loops=1)
              Buffers: shared hit=3
              ->  Nested Loop (actual time=0.029..0.061 rows=26 loops=1)
                    Buffers: shared hit=3
                    ->  Seq Scan on doctors d (actual time=0.006..0.007 rows=1 loops=1)
                          Filter: (is_active AND (id = '<doctor-id>'::uuid))
                          Rows Removed by Filter: 7
                          Buffers: shared hit=1
                    ->  Nested Loop Anti Join (actual time=0.021..0.051 rows=26 loops=1)
                          Join Filter: (((((now() AT TIME ZONE 'Asia/Kolkata'::text))::date + g.n) >= dl.start_date) AND ((((now() AT TIME ZONE 'Asia/Kolkata'::text))::date + g.n) <= dl.end_date))
                          Rows Removed by Join Filter: 26
                          Buffers: shared hit=2
                          ->  Hash Join (actual time=0.018..0.031 rows=26 loops=1)
                                Hash Cond: (wh.weekday = (EXTRACT(dow FROM (((now() AT TIME ZONE 'Asia/Kolkata'::text))::date + g.n)))::integer)
                                Buffers: shared hit=1
                                ->  Seq Scan on doctor_working_hours wh (actual time=0.004..0.005 rows=13 loops=1)
                                      Filter: (doctor_id = '<doctor-id>'::uuid)
                                      Rows Removed by Filter: 72
                                      Buffers: shared hit=1
                                ->  Hash (actual time=0.011..0.011 rows=14 loops=1)
                                      Buckets: 1024  Batches: 1  Memory Usage: 9kB
                                      ->  Function Scan on generate_series g (actual time=0.003..0.003 rows=14 loops=1)
                          ->  Materialize (actual time=0.000..0.000 rows=1 loops=26)
                                Buffers: shared hit=1
                                ->  Seq Scan on doctor_leaves dl (actual time=0.001..0.002 rows=1 loops=1)
                                      Filter: (doctor_id = '<doctor-id>'::uuid)
                                      Buffers: shared hit=1
              ->  Function Scan on generate_series gs (actual time=0.001..0.003 rows=8 loops=26)
                    Filter: ((slot_start AT TIME ZONE 'Asia/Kolkata'::text) > now())
        ->  Materialize (actual time=0.000..0.000 rows=9 loops=196)
              Buffers: shared hit=2
              ->  Seq Scan on appointments a (actual time=0.002..0.007 rows=9 loops=1)
                    Filter: (((status)::text <> 'CANCELLED'::text) AND (doctor_id = '<doctor-id>'::uuid))
                    Rows Removed by Filter: 47
                    Buffers: shared hit=2
Planning Time: 0.362 ms
Execution Time: 1.270 ms
```

</details>

<details>
<summary>Monthly report per-doctor breakdown plan</summary>

```text
Sort (actual time=0.051..0.052 rows=8 loops=1)
  Sort Key: ((count(a.id))::integer) DESC
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=4
  ->  HashAggregate (actual time=0.045..0.049 rows=8 loops=1)
        Group Key: d.id, u.name
        Batches: 1  Memory Usage: 24kB
        Buffers: shared hit=4
        ->  Hash Join (actual time=0.014..0.032 rows=42 loops=1)
              Hash Cond: (d.user_id = u.id)
              Buffers: shared hit=4
              ->  Hash Right Join (actual time=0.008..0.020 rows=42 loops=1)
                    Hash Cond: (a.doctor_id = d.id)
                    Buffers: shared hit=3
                    ->  Seq Scan on appointments a (actual time=0.002..0.007 rows=41 loops=1)
                          Filter: ((scheduled_at >= '2026-11-30 18:30:00+00'::timestamp with time zone) AND (scheduled_at < '2026-12-31 18:30:00+00'::timestamp with time zone))
                          Rows Removed by Filter: 15
                          Buffers: shared hit=2
                    ->  Hash (actual time=0.005..0.005 rows=8 loops=1)
                          Buckets: 1024  Batches: 1  Memory Usage: 9kB
                          Buffers: shared hit=1
                          ->  Seq Scan on doctors d (actual time=0.002..0.003 rows=8 loops=1)
                                Buffers: shared hit=1
              ->  Hash (actual time=0.005..0.005 rows=25 loops=1)
                    Buckets: 1024  Batches: 1  Memory Usage: 10kB
                    Buffers: shared hit=1
                    ->  Seq Scan on users u (actual time=0.001..0.002 rows=25 loops=1)
                          Buffers: shared hit=1
Planning:
  Buffers: shared hit=22
Planning Time: 0.134 ms
Execution Time: 0.071 ms
```

</details>

## Demo accounts

Example seeded accounts:

| Role | Email |
| --- | --- |
| Doctor | demo.doctor1@example.com |
| Patient | demo.patient1@example.com |

The seed script is located at scripts/seed.ts.
It requires SEED_PASSWORD with at least 12 characters.

Use a dedicated demo database for seeding.
Admin accounts must be provisioned separately through
an authorized setup process.

Passwords are shared privately and are not committed
to version control.
