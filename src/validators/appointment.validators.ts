import { z } from "zod";

export const createAppointmentSchema = z.object({
    doctorId: z.string().uuid(),

    date: z.iso.date(),

    time: z.string().regex(
        /^([01]\d|2[0-3]):[0-5]\d$/
    ),

    reason: z.string().trim().min(10).max(300),

    prescriptionIds: z.array(
        z.string().uuid()
    ).max(10).default([])
});

export type CreateAppointmentInput =
    z.infer<typeof createAppointmentSchema>;

export const appointmentIdSchema =
    z.string().uuid();

export const appointmentStatusSchema = z.enum([
    "COMPLETED",
    "CANCELLED",
    "NO_SHOW"
]);

export const updateAppointmentStatusSchema = z.object({
    status: appointmentStatusSchema,

    reason: z.string()
        .trim()
        .min(3)
        .max(300)
        .optional()
});
export const rescheduleSchema = createAppointmentSchema.pick({ date: true, time: true }).extend({
    currentDate: createAppointmentSchema.shape.date,
    currentTime: createAppointmentSchema.shape.time,
}).strict().refine(input => input.date !== input.currentDate || input.time !== input.currentTime, {
    message: "Choose a different appointment time",
    path: ["time"],
});

export type RescheduleInput = z.infer<typeof rescheduleSchema>;
