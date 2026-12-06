import { z } from "zod";
export const createAppointmentSchema = z.object({
    doctorId: z.string().uuid(),
    date: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
        const date = new Date(value);
        return !isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
    }, "Invalid appointment date"),
    time: z.string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    reason: z.string().trim().min(10).max(300),
});
export type CreateAppointmentInput = z.infer< 
typeof createAppointmentSchema
>;
export const  appointmentIdSchema = z.string().uuid();
export const appointmentStatusSchema = z.enum([
    "confirmed",
    "cancelled",
    "completed"
]);