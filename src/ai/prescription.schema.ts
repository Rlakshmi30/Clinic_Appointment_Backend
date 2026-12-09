import { z } from "zod";

export const medicineSchema = z.strictObject({
  name: z.string().nullable(),
  dosage: z.string().nullable(),
  frequency: z.string().nullable(),
  duration: z.string().nullable(),
});

export const prescriptionSummarySchema = z.strictObject({
  medicines: z.array(medicineSchema),
  diagnosis: z.string().nullable(),
  doctorName: z.string().nullable(),
  date: z.string().nullable(),
  advice: z.string().nullable(),
  confidence: z.number().min(0).max(1).nullable(),
});

export type PrescriptionSummary = z.infer<
  typeof prescriptionSummarySchema
>;
