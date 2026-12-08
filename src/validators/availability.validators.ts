
import { z } from "zod";

const timeSchema = z.string().regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    "Invalid time"
);

export const doctorIdSchema = z.string().uuid();

export const workingHoursSchema = z.object({
    hours: z.array(
        z.object({
            weekday: z.number().int().min(0).max(6),
            startTime: timeSchema,
            endTime: timeSchema
        }).refine(
            h => h.endTime > h.startTime,
            "End time must be after start time"
        )
    ).max(50)
}).superRefine((data, ctx) => {
    const hours = data.hours;

    for (let i = 0; i < hours.length; i++) {
        for (let j = i + 1; j < hours.length; j++) {
            const a = hours[i];
            const b = hours[j];

            if (
                a.weekday === b.weekday &&
                a.startTime < b.endTime &&
                b.startTime < a.endTime
            ) {
                ctx.addIssue({
                    code: "custom",
                    message: "Working hours cannot overlap",
                    path: ["hours", j]
                });
            }
        }
    }
});

export const leaveSchema = z.object({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    reason: z.string().trim().max(300).optional()
}).refine(
    data => data.endDate >= data.startDate,
    "Invalid leave date range"
);

export type WorkingHoursInput =
    z.infer<typeof workingHoursSchema>;

export type LeaveInput =
    z.infer<typeof leaveSchema>;
