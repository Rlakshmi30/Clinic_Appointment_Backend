import { Request, Response, NextFunction } from "express";
import { createDoctorServices, getAllDoctorsServices } from "../services/doctor.service";

export const createDoctorController = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    try {
        const doctor = await createDoctorServices(req.body);

        res.status(201).json({
            success: true,
            message: "Doctor created successfully",
            data: doctor,
        });
    } catch (error) {
        next(error);
    }
};
export const getAllDoctorsController = async (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    try{
        const doctors = await getAllDoctorsServices();
        res.status(200).json({
            success: true,
            message: "Doctors fetched successfully",
            data: doctors,
        });
    } catch (error) {
        next(error);
    }
}