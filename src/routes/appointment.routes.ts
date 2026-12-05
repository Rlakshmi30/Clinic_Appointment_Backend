import { Router } from "express";

import {
    createAppointmentController,
    getAppointmentsController,
    getAppointmentController,
    updateAppointmentStatusController
} from "../controllers/appointment.controller";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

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
    getAppointmentsController
);

router.get(
    "/:id",
    authenticate,
    getAppointmentController
);

router.patch(
    "/:id/status",
    authenticate,
    updateAppointmentStatusController
);

export default router;