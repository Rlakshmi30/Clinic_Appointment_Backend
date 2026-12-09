import { pool } from "../config/database";
import { storage } from "../storage/local.storage";
import { getLLMProvider } from "../ai/llm.provider";
import type { LLMProvider } from "../ai/llm.interface";
import { prescriptionSummarySchema } from "../ai/prescription.schema";
import { PROMPT_VERSION } from "../ai/prescription.prompt";

const ATTEMPT_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 2;
const DAILY_ATTEMPTS = 20;

export async function recoverPrescriptionJobs() {
  await pool.query(
    "UPDATE prescriptions " +
    "SET status = CASE WHEN attempts < $1 THEN 'PENDING' ELSE 'FAILED' END, " +
    "    analysis_lease_until = NULL, error_message = 'Prescription analysis interrupted', updated_at = NOW() " +
    "WHERE status = 'PROCESSING' AND COALESCE(analysis_lease_until, updated_at + INTERVAL '60 seconds') <= NOW()",
    [MAX_ATTEMPTS]
  );
}

export async function claimPrescriptionJob() {
  const { rows: [job] } = await pool.query(
    `WITH today AS (
      SELECT (statement_timestamp() AT TIME ZONE 'UTC')::date AS day
    ), candidate AS (
      SELECT p.id, p.patient_id, today.day
      FROM prescriptions p CROSS JOIN today
      LEFT JOIN prescription_analysis_usage u ON u.patient_id = p.patient_id AND u.analysis_day = today.day
      WHERE p.status = 'PENDING' AND p.attempts < $1 AND COALESCE(u.attempts, 0) < $2
      ORDER BY p.updated_at, p.id LIMIT 1 FOR UPDATE OF p SKIP LOCKED
    ), reserved AS (
      INSERT INTO prescription_analysis_usage (patient_id, analysis_day, attempts)
      SELECT patient_id, day, 1 FROM candidate
      ON CONFLICT (patient_id, analysis_day) DO UPDATE
      SET attempts = prescription_analysis_usage.attempts + 1
      WHERE prescription_analysis_usage.attempts < $2
      RETURNING patient_id
    )
    UPDATE prescriptions p
    SET status = 'PROCESSING', attempts = p.attempts + 1,
        analysis_lease_until = statement_timestamp() + INTERVAL '60 seconds', updated_at = NOW()
    FROM candidate c JOIN reserved r ON r.patient_id = c.patient_id
    WHERE p.id = c.id
    RETURNING p.id, p.storage_path, p.mime_type, p.attempts`,
    [MAX_ATTEMPTS, DAILY_ATTEMPTS]
  );
  return job as { id: string; storage_path: string; mime_type: string; attempts: number } | undefined;
}

export async function withPrescriptionDeadline<T>(work: (signal: AbortSignal) => Promise<T>, delay = ATTEMPT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Prescription analysis timed out"));
          controller.abort();
        }, delay);
      }),
      work(controller.signal),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function processPrescription(provider: LLMProvider) {
  await recoverPrescriptionJobs();
  const job = await claimPrescriptionJob();
  if (!job) return;

  let response;
  let summary;
  try {
    response = await withPrescriptionDeadline(async signal => {
      const buffer = await storage.read(job.storage_path, signal);
      signal.throwIfAborted();
      return provider.analyzePrescription({ buffer, mimeType: job.mime_type, signal });
    });
    summary = prescriptionSummarySchema.parse(JSON.parse(response.rawResponse));
  } catch {
    await pool.query(
      `UPDATE prescriptions SET status = $3, error_message = 'Prescription analysis failed',
          raw_llm_response = NULL, analysis_lease_until = NULL, updated_at = NOW()
       WHERE id = $1 AND attempts = $2 AND status = 'PROCESSING' AND analysis_lease_until > NOW()`,
      [job.id, job.attempts, job.attempts < MAX_ATTEMPTS ? "PENDING" : "FAILED"]
    );
    return;
  }

  await pool.query(
    `UPDATE prescriptions SET status = 'DONE', ai_summary = $3::jsonb, raw_llm_response = NULL,
        model_name = $4, prompt_version = $5, error_message = NULL, analysis_lease_until = NULL, updated_at = NOW()
     WHERE id = $1 AND attempts = $2 AND status = 'PROCESSING' AND analysis_lease_until > NOW()`,
    [job.id, job.attempts, JSON.stringify(summary), response.modelName, PROMPT_VERSION]
  );
}

let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

export function startPrescriptionWorker() {
  if (timer || !process.env.LLM_PROVIDER) return;
  let provider: LLMProvider;
  try {
    provider = getLLMProvider();
  } catch {
    console.error("Prescription worker disabled because provider configuration is incomplete");
    return;
  }

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await processPrescription(provider);
    } catch {
      console.error("Prescription queue update failed");
    } finally {
      running = false;
    }
  };
  timer = setInterval(() => void tick(), 5000);
  void tick();
}

export function stopPrescriptionWorker() {
  clearInterval(timer);
  timer = undefined;
}
