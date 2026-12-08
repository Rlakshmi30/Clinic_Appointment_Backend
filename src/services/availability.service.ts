
import { availabilityRepository } from
    "../repositories/availability.repository";

export const availabilityService = {

    async getDoctorDetails(doctorId: string) {
        const doctor =
            await availabilityRepository.getDoctor(doctorId);

        const workingHours =
            await availabilityRepository.getWorkingHours(doctorId);

        return { ...doctor, workingHours };
    },

    async getFreeSlots(doctorId: string) {
        const slots =
            await availabilityRepository.getFreeSlots(doctorId);

        const grouped: Record<string, string[]> = {};

        for (const slot of slots) {
            if (!grouped[slot.date]) {
                grouped[slot.date] = [];
            }

            grouped[slot.date].push(slot.time);
        }

        return Object.entries(grouped).map(
            ([date, times]) => ({ date, times })
        );
    }
};
