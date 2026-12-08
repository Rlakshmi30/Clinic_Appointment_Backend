
import { z } from "zod";

export const prescriptionIdSchema = z.string().uuid();

export const prescriptionUploadSchema = z.object({
    title: z.string().trim().max(200).optional(),

    prescriptionDate: z.iso.date().optional()
});

export const attachmentSchema = z.object({
    prescriptionId: z.string().uuid()
});
