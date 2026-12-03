
import { appointmentRepository } from "../repositories/appointment.repository.js";
import { CreateAppointmentInput } from "../validators/appointment.validators.js";

export const appointmentService = {
  async createAppointment(
    userId: string,
    data: CreateAppointmentInput
  ) {
    return appointmentRepository.create(
      userId,
      data.doctorId,
      data.date,
      data.time,
      data.reason
    );
  },
};
