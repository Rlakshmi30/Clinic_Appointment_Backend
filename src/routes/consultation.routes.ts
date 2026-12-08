
import { Router } from "express";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

import {
    saveConsultation,
    getConsultation
} from "../controllers/consultation.controller";

const router = Router();

router.put(
    "/:appointmentId",
    authenticate,
    authorize("doctor"),
    saveConsultation
);

router.get(
    "/:appointmentId",
    authenticate,
    authorize("doctor", "patient"),
    getConsultation
);

export default router;
