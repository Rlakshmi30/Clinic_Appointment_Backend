
import bcrypt from "bcrypt";

import {
    createDoctorRecord,
    getAllDoctors,
    deactivateDoctor,
    getSpecializations
} from "../repositories/doctor.repository";

import type { DoctorFilters } from
    "../repositories/doctor.repository";

import type { CreateDoctorInput } from
    "../validators/doctor.validators";

export const createDoctorServices = async (
    data: CreateDoctorInput
) => {
    const passwordHash = await bcrypt.hash(
        data.password, 12
    );

    return createDoctorRecord({
        name: data.name,
        email: data.email,
        passwordHash,
        specialization: data.specialization,
        licenseNumber: data.licenseNumber,
        consultationFee: data.consultationFee,
        experienceYears: data.experienceYears,
        slotDuration: data.slotDuration,
        bio: data.bio
    });
};

export const getAllDoctorsServices = async (
    filters: DoctorFilters = {}
) => {
    return getAllDoctors(filters);
};

export const deactivateDoctorServices =
    deactivateDoctor;

export const getSpecializationsServices =
    getSpecializations;
