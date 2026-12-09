import { Router } from "express";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

import {
    createAppointmentController,
    getAppointmentsController,
    getAppointmentController,
    updateAppointmentStatusController,
    rescheduleAppointment
} from "../controllers/appointment.controller";

const router = Router();

router.post(
    "/",
    authenticate,
    authorize("patient"),
    createAppointmentController
);

router.get(
    "/",
    authenticate,
    authorize("patient", "doctor", "admin"),
    getAppointmentsController
);

router.get(
    "/:id",
    authenticate,
    authorize("patient", "doctor", "admin"),
    getAppointmentController
);

router.patch(
    "/:id/status",
    authenticate,
    authorize("patient", "doctor", "admin"),
    updateAppointmentStatusController
);

router.patch("/:id/reschedule", authenticate, authorize("patient"), rescheduleAppointment);

export default router;