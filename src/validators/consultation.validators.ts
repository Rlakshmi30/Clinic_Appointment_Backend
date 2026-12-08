
import { z } from "zod";

export const consultationSchema = z.object({
    diagnosis: z.string().trim().min(2).max(2000),

    prescriptionText:
        z.string().trim().max(5000).optional(),

    followUpAdvice:
        z.string().trim().max(2000).optional()
});

export const consultationIdSchema =
    z.string().uuid();
