import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import bcrypt from "bcrypt";
import cookieParser from "cookie-parser";
import express, { type Router } from "express";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const enabled = process.env.CLINIC_INTEGRATION === "1";
const suite = enabled ? describe : describe.skip;

suite("appointment, password and leave API integration (isolated PostgreSQL schema)", () => {
  const schema = "clinic_integration_" + randomUUID().replaceAll("-", "");
  const password = "Test-Only-" + randomUUID();
  const replacement = "Replacement-" + randomUUID();
  const adminEmail = "admin@example.test";
  const doctorEmail = "doctor@example.test";
  const patientEmail = "patient@example.test";
  const otherEmail = "other@example.test";
  let adminPool: Pool | undefined;
  let applicationPool: Pool | undefined;
  let client: ReturnType<typeof request>;
  let doctorId: string;
  let date: string;
  let nextDate: string;
  let lastDate: string;
  let doctorToken: string;
  let patientToken: string;
  let otherToken: string;
  let adminToken: string;
  let schemaCreated = false;
  let uploadDirectory: string;
  let prescriptionId: string;
  let worker: typeof import("../src/workers/prescription.worker.js");
  const bearer = (token: string) => "Bearer " + token;
  const login = (email: string, secret = password) =>
    client.post("/auth/login").send({ email, password: secret });

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      throw new Error("Integration fixtures may only run against local PostgreSQL");
    }
    adminPool = new Pool({ connectionString: url.href });
    await adminPool.query("CREATE SCHEMA " + schema);
    schemaCreated = true;
    url.searchParams.set("options", "-c search_path=" + schema + ",pg_catalog");
    process.env.DATABASE_URL = url.href;
    uploadDirectory = await mkdtemp(join(tmpdir(), "clinic-upload-integration-"));
    process.env.UPLOAD_DIR = uploadDirectory;

    const { pool } = await import("../src/config/database.js");
    applicationPool = pool;
    const conn = await pool.connect();
    try {
      for (const filename of (await readdir("migrations")).filter(file => file.endsWith(".sql")).sort()) {
        await conn.query(await readFile("migrations/" + filename, "utf8"));
      }
      const hash = await bcrypt.hash(password, 12);
      await conn.query("INSERT INTO users (name,email,password_hash,role) VALUES ('Integration admin',$1,$2,'admin')", [adminEmail, hash]);
      const dates = await conn.query("SELECT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 3)::text AS date, ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 4)::text AS next_date, ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 5)::text AS last_date");
      ({date, next_date: nextDate, last_date: lastDate} = dates.rows[0]);
    } finally {
      conn.release();
    }

    const { default: authRoutes } = await import("../src/routes/auth.routes.js");
    const { default: appointmentRoutes } = await import("../src/routes/appointment.routes.js");
    const { default: doctorRoutes } = await import("../src/routes/doctor.routes.js");
    const { default: prescriptionRoutes } = await import("../src/routes/prescription.routes.js");
    const { default: reportRoutes } = await import("../src/routes/report.routes.js");
    worker = await import("../src/workers/prescription.worker.js");
    const { errorMiddleware } = await import("../src/middleware/error.middleware.js");
    const app = express();
    app.use(express.json(), cookieParser());
    app.use("/auth", authRoutes as unknown as Router);
    app.use("/appointments", appointmentRoutes as unknown as Router);
    app.use("/doctors", doctorRoutes as unknown as Router);
    app.use("/reports", reportRoutes as unknown as Router);
    app.use("/prescriptions", prescriptionRoutes as unknown as Router);
    app.use(errorMiddleware);
    client = request(app);

    const admin = await login(adminEmail).expect(200);
    adminToken = admin.body.data.accessToken;
    for (const email of [patientEmail, otherEmail]) {
      await client.post("/auth/register").send({ name: "Integration patient", email, password, phone: "5550101000" }).expect(201);
    }
    patientToken = (await login(patientEmail).expect(200)).body.data.accessToken;
    otherToken = (await login(otherEmail).expect(200)).body.data.accessToken;
    const created = await client.post("/doctors").set("Authorization", bearer(adminToken)).send({
      name: "Integration doctor", email: doctorEmail, password, phone: "5550101001",
      specialization: "Cardiology", licenseNumber: "INTEGRATION-01", consultationFee: 500,
      experienceYears: 1, slotDuration: 30,
    }).expect(201);
    const directory = await client.get("/doctors").set("Authorization", bearer(adminToken)).expect(200);
    doctorId = directory.body.data.find((item: { email: string }) => item.email === doctorEmail).id;
    expect(created.body.success).toBe(true);
    expect(directory.body.data.find((item: { id: string }) => item.id === doctorId))
      .toMatchObject({ consultation_fee: "500.00" });
    const storedFee = await pool.query("SELECT consultation_fee_paise FROM doctors WHERE id=$1", [doctorId]);
    expect(storedFee.rows[0].consultation_fee_paise).toBe("50000");
  }, 30_000);

  afterAll(async () => {
    await applicationPool?.end();
    try {
      if (schemaCreated) await adminPool?.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await adminPool?.end();
      if (uploadDirectory) await rm(uploadDirectory, { recursive: true, force: true });
    }
  });

  it("requires doctor setup, validates passwords, and revokes prior access and refresh sessions", async () => {
    const before = await login(doctorEmail).expect(200);
    const old = bearer(before.body.data.accessToken);
    expect(before.body.data.user.mustChangePassword).toBe(true);
    await client.get("/doctors").set("Authorization", old).expect(403);
    await client.get("/auth/me").set("Authorization", old).expect(200);
    await client.patch("/auth/password").set("Authorization", old)
      .send({currentPassword: password, newPassword: "short"}).expect(400);
    await client.patch("/auth/password").set("Authorization", old)
      .send({currentPassword: replacement, newPassword: password}).expect(400);
    await client.patch("/auth/password").set("Authorization", old)
      .send({currentPassword: password, newPassword: password}).expect(400);
    const updated = await client.patch("/auth/password").set("Authorization", old)
      .send({currentPassword: password, newPassword: replacement}).expect(200);
    doctorToken = updated.body.data.accessToken;
    expect(updated.body.data.user.mustChangePassword).toBe(false);
    await client.get("/doctors").set("Authorization", old).expect(401);
    await client.post("/auth/refresh").set("Cookie", before.headers["set-cookie"][0].split(";")[0]).expect(401);
    await login(doctorEmail).expect(401);
    await login(doctorEmail, replacement).expect(200);
    await client.get("/doctors").set("Authorization", bearer(doctorToken)).expect(200);
  }, 15_000);

  it("changes an established patient password and rotates the session", async () => {
    const previous = bearer(patientToken);
    const updated = await client.patch("/auth/password").set("Authorization", previous)
      .send({currentPassword: password, newPassword: replacement}).expect(200);
    patientToken = updated.body.data.accessToken;
    await client.get("/appointments").set("Authorization", previous).expect(401);
    expect((await login(patientEmail, replacement).expect(200)).body.data.user.mustChangePassword).toBe(false);
  });

  it("reschedules in place at the booking limit, rejects conflicts and stale writes, and preserves attachments", async () => {
    await client.put("/doctors/" + doctorId + "/working-hours").set("Authorization", bearer(doctorToken)).send({
      hours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, startTime: "09:00", endTime: "17:00" })),
    }).expect(200);

    const book = (token: string, day: string, time: string, prescriptionIds: string[] = []) => client.post("/appointments")
      .set("Authorization", bearer(token)).send({doctorId, date: day, time, reason: "Integration verification", prescriptionIds});
    const prescription = await applicationPool!.query(
      "INSERT INTO prescriptions (patient_id, original_filename, storage_path, mime_type, file_size, status) SELECT p.id, 'integration.pdf','integration-test-only','application/pdf',1,'DONE' FROM patients p JOIN users u ON u.id=p.user_id WHERE u.email=$1 RETURNING id",
      [patientEmail]
    );
    const original = (await book(patientToken, date, "09:00", [prescription.rows[0].id]).expect(201)).body.data;
    expect(original).toMatchObject({ appointments_date: date, appointments_time: "09:00:00" });
    const stored = await applicationPool!.query("SELECT scheduled_at FROM appointments WHERE id=$1", [original.id]);
    expect(stored.rows[0].scheduled_at.toISOString()).toBe(date + "T03:30:00.000Z");
    await book(patientToken, nextDate, "09:00").expect(201);
    await book(patientToken, lastDate, "09:00").expect(201);
    const other = (await book(otherToken, date, "10:00").expect(201)).body.data;

    const move = (token: string, target: string) => client.patch("/appointments/" + original.id + "/reschedule")
      .set("Authorization", bearer(token)).send({ currentDate: date, currentTime: "09:00", date, time: target });
    await move(otherToken, "11:00").expect(404);
    await move(doctorToken, "11:00").expect(403);
    await move(patientToken, "09:00").expect(400);
    await move(patientToken, "10:00").expect(409);
    const kept = await applicationPool!.query("SELECT to_char(scheduled_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS time FROM appointments WHERE id=$1", [original.id]);
    expect(kept.rows[0].time).toBe("09:00");
    const competing = await Promise.all([move(patientToken, "11:00"), move(patientToken, "12:00")]);
    expect(competing.map(result => result.status).sort()).toEqual([200, 409]);
    const moved = competing.find(result => result.status === 200)!.body.data;
    expect(moved).toMatchObject({ id: original.id, reason: original.reason, status: "BOOKED" });
    const attachment = await applicationPool!.query("SELECT prescription_id FROM appointment_prescriptions WHERE appointment_id=$1", [original.id]);
    expect(attachment.rows).toEqual([{ prescription_id: prescription.rows[0].id }]);

    const slotsOnDate = async () => {
      const response = await client.get("/doctors/" + doctorId + "/slots")
        .set("Authorization", bearer(otherToken)).expect(200);
      return response.body.data.find((day: { date: string }) => day.date === date).times;
    };
    expect(await slotsOnDate()).not.toContain("10:00");
    await client.patch("/appointments/" + other.id + "/status")
      .set("Authorization", bearer(otherToken)).send({ status: "CANCELLED" }).expect(200);
    expect(await slotsOnDate()).toContain("10:00");
    await book(otherToken, date, "10:00").expect(201);
  });

  it("limits leave removal to its doctor or an admin and restores availability", async () => {
    const leaveDay = (await applicationPool!.query("SELECT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 6)::text AS day")).rows[0].day;
    const leave = (await client.post("/doctors/" + doctorId + "/leaves").set("Authorization", bearer(doctorToken))
      .send({ startDate: leaveDay, endDate: leaveDay }).expect(201)).body.data;
    const endpoint = "/doctors/" + doctorId + "/leaves/" + leave.id;
    await client.delete(endpoint).set("Authorization", bearer(patientToken)).expect(403);
    await client.delete("/doctors/" + randomUUID() + "/leaves/" + leave.id).set("Authorization", bearer(adminToken)).expect(404);
    const slots = () => client.get("/doctors/" + doctorId + "/slots").set("Authorization", bearer(patientToken)).expect(200);
    expect((await slots()).body.data.some((day: { date: string }) => day.date === leaveDay)).toBe(false);
    await client.delete(endpoint).set("Authorization", bearer(doctorToken)).expect(200);
    await client.delete(endpoint).set("Authorization", bearer(doctorToken)).expect(404);
    expect((await slots()).body.data.some((day: { date: string }) => day.date === leaveDay)).toBe(true);
  });

  it("reports fractional rupees in the IST month across a UTC boundary", async () => {
    await applicationPool!.query("UPDATE doctors SET consultation_fee_paise=50025 WHERE id=$1", [doctorId]);
    await applicationPool!.query(
      `INSERT INTO appointments (patients_id, doctor_id, scheduled_at, status)
       SELECT p.id, $1, event.instant, 'COMPLETED'
       FROM patients p JOIN users u ON u.id=p.user_id
       CROSS JOIN (VALUES ('2099-01-31 18:29+00'::timestamptz), ('2099-01-31 18:30+00'::timestamptz)) event(instant)
       WHERE u.email=$2`,
      [doctorId, patientEmail],
    );
    const response = await client.get("/reports/monthly?month=2099-02")
      .set("Authorization", bearer(adminToken)).expect(200);
    expect(response.body.data.summary).toMatchObject({ completed: 1, estimated_revenue: "500.25" });
    expect(response.body.data.doctors).toContainEqual(expect.objectContaining({
      doctor_id: doctorId, completed: 1, estimated_revenue: "500.25",
    }));
  });

  const testFile = Buffer.from("%PDF-1.4 fixture for upload validation");
  const fixture = (token = patientToken) => client.post("/prescriptions").set("Authorization", bearer(token))
    .attach("file", testFile, { filename: "analysis-test.pdf", contentType: "application/pdf" });
  const queueState = async (id: string) => (await applicationPool!.query(
    "SELECT status, attempts, ai_summary, raw_llm_response, analysis_lease_until FROM prescriptions WHERE id=$1", [id]
  )).rows[0];


  it("enforces prescription retry authorization and status rules", async () => {
    const uploaded = await fixture().expect(201);
    const id = uploaded.body.data.id;
    const endpoint = "/prescriptions/" + id + "/retry";

    try {
      await client.post(endpoint).expect(401);

      await client.post(endpoint)
        .set("Authorization", bearer(patientToken)).expect(409);

      await applicationPool!.query(
        "UPDATE prescriptions SET status='FAILED', attempts=2 WHERE id=$1",
        [id]
      );

      await client.post(endpoint)
        .set("Authorization", bearer(otherToken)).expect(404);

      await client.post(endpoint)
        .set("Authorization", bearer(doctorToken)).expect(403);

      await client.post(endpoint)
        .set("Authorization", bearer(adminToken)).expect(403);

      expect(await queueState(id)).toMatchObject({
        status: "FAILED",
        attempts: 2
      });

      const responses = await Promise.all([
        client.post(endpoint).set("Authorization", bearer(patientToken)),
        client.post(endpoint).set("Authorization", bearer(patientToken))
      ]);

      expect(responses.map(r => r.status).sort()).toEqual([202, 409]);

      expect(await queueState(id)).toMatchObject({
        status: "PENDING",
        attempts: 0
      });
    } finally {
      await client.delete("/prescriptions/" + id)
        .set("Authorization", bearer(patientToken)).expect(200);
    }
  });

  it("rejects unauthenticated prescription upload", async () => {
    await client.post("/prescriptions").attach("file", testFile, "test.pdf").expect(401);
  });

  it("rejects prescription uploads from doctors", async () => {
    await fixture(doctorToken).expect(403);
  });

  it("validates file signatures before storing prescription attachments", async () => {
    await client.post("/prescriptions").set("Authorization", bearer(patientToken))
      .attach("file", Buffer.from("not a PDF"), { filename: "test.pdf", contentType: "application/pdf" }).expect(400);
  });

  it("stores an authorized upload with a queued analysis and hides storage metadata", async () => {
    const uploaded = await fixture().expect(201);
    prescriptionId = uploaded.body.data.id;
    expect(uploaded.body.data).toMatchObject({ status: "PENDING", mime_type: "application/pdf" });
    expect(uploaded.body.data).not.toHaveProperty("storage_path");
  });

  it("prevents a different patient from reading or deleting an uploaded prescription", async () => {
    await client.get("/prescriptions/" + prescriptionId).set("Authorization", bearer(otherToken)).expect(404);
    await client.delete("/prescriptions/" + prescriptionId).set("Authorization", bearer(otherToken)).expect(404);
  });

  it("prevents a doctor without an attachment from downloading the file", async () => {
    await client.get("/prescriptions/" + prescriptionId + "/download").set("Authorization", bearer(doctorToken)).expect(404);
  });

  it("serves a patient's own download with private no-store headers", async () => {
    const result = await client.get("/prescriptions/" + prescriptionId + "/download")
      .set("Authorization", bearer(patientToken)).expect(200);
    expect(result.headers["cache-control"]).toBe("private, no-store");
    expect(result.headers["content-disposition"]).toBe("attachment");
  });

  it("validates and persists a structured summary without storing a raw response", async () => {
    const { MockLLMProvider } = await import("../src/ai/mock.provider.js");
    await worker.processPrescription(new MockLLMProvider());
    expect(await queueState(prescriptionId)).toMatchObject({
      status: "DONE", attempts: 1, raw_llm_response: null, analysis_lease_until: null, ai_summary: { medicines: [] },
    });
    const result = await client.get("/prescriptions/" + prescriptionId).set("Authorization", bearer(patientToken)).expect(200);
    expect(result.body.data.disclaimer).toMatch(/AI-generated/);
    expect(result.body.data).not.toHaveProperty("raw_llm_response");
  });

  it("fails invalid structured output after exactly two attempts", async () => {
    const id = (await fixture().expect(201)).body.data.id;
    const provider = { analyzePrescription: async () => ({ rawResponse: '{"medicines":[],"patientName":"fixture"}', modelName: "contract-test" }) };
    await worker.processPrescription(provider);
    expect(await queueState(id)).toMatchObject({ status: "PENDING", attempts: 1, raw_llm_response: null });
    await worker.processPrescription(provider);
    await worker.processPrescription(provider);
    expect(await queueState(id)).toMatchObject({ status: "FAILED", attempts: 2, ai_summary: null, raw_llm_response: null });
  });

  it("recovers an expired first lease but leaves active leases alone", async () => {
    const expired = (await fixture().expect(201)).body.data.id;
    const active = (await fixture().expect(201)).body.data.id;
    await applicationPool!.query("UPDATE prescriptions SET status='PROCESSING', attempts=1, analysis_lease_until=NOW()-INTERVAL '1 second' WHERE id=$1", [expired]);
    await applicationPool!.query("UPDATE prescriptions SET status='PROCESSING', attempts=1, analysis_lease_until=NOW()+INTERVAL '1 hour' WHERE id=$1", [active]);
    await worker.recoverPrescriptionJobs();
    expect(await queueState(expired)).toMatchObject({ status: "PENDING", attempts: 1, analysis_lease_until: null });
    expect(await queueState(active)).toMatchObject({ status: "PROCESSING", attempts: 1 });
    await client.delete("/prescriptions/" + active).set("Authorization", bearer(patientToken)).expect(200);
  });

  it("fails an interrupted second attempt without leasing it again", async () => {
    const id = (await fixture().expect(201)).body.data.id;
    await applicationPool!.query("UPDATE prescriptions SET status='PROCESSING', attempts=2, analysis_lease_until=NOW()-INTERVAL '1 second' WHERE id=$1", [id]);
    await worker.recoverPrescriptionJobs();
    expect(await queueState(id)).toMatchObject({ status: "FAILED", attempts: 2, analysis_lease_until: null });
  });

  it("enforces the twentieth reservation across concurrent workers and allows another patient to proceed", async () => {
    await applicationPool!.query(
      "UPDATE prescription_analysis_usage SET attempts=19 WHERE patient_id=(SELECT p.id FROM patients p JOIN users u ON p.user_id=u.id WHERE u.email=$1) AND analysis_day=(NOW() AT TIME ZONE 'UTC')::date",
      [patientEmail]
    );
    await fixture().expect(201);
    const claims = await Promise.all([worker.claimPrescriptionJob(), worker.claimPrescriptionJob()]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await worker.claimPrescriptionJob()).toBeUndefined();
    const independent = (await fixture(otherToken).expect(201)).body.data.id;
    expect((await worker.claimPrescriptionJob())?.id).toBe(independent);
  });

  it("aborts a stalled provider operation without waiting for it to settle", async () => {
    let signal: AbortSignal | undefined;
    const operation = worker.withPrescriptionDeadline(input => {
      signal = input;
      return new Promise(() => {});
    }, 5);
    await expect(operation).rejects.toThrow("timed out");
    expect(signal?.aborted).toBe(true);
  });
});

