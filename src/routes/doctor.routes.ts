
import { Router } from "express";

import {
    createDoctorController,
    getAllDoctorsController,
    deactivateDoctorController,
    getSpecializationsController
} from "../controllers/doctor.controller";

import {
    getDoctorDetails,
    getFreeSlots,
    setWorkingHours,
    addLeave,
    getLeaves,
    removeLeave
} from "../controllers/availability.controller";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

const router = Router();

router.post(
    "/",
    authenticate,
    authorize("admin"),
    createDoctorController
);

router.get(
    "/",
    authenticate,
    getAllDoctorsController
);

router.get(
    "/specializations",
    authenticate,
    getSpecializationsController
);

router.get(
    "/:id",
    authenticate,
    getDoctorDetails
);

router.get(
    "/:id/slots",
    authenticate,
    getFreeSlots
);

router.patch(
    "/:id/deactivate",
    authenticate,
    authorize("admin"),
    deactivateDoctorController
);

router.put(
    "/:id/working-hours",
    authenticate,
    authorize("doctor", "admin"),
    setWorkingHours
);

router.post(
    "/:id/leaves",
    authenticate,
    authorize("doctor", "admin"),
    addLeave
);

router.get(
    "/:id/leaves",
    authenticate,
    authorize("doctor", "admin"),
    getLeaves
);

router.delete("/:id/leaves/:leaveId", authenticate, authorize("doctor", "admin"), removeLeave);

export default router;
