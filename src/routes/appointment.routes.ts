import { Router } from "express";
import { createAppointmentController } from "../controllers/appointment.controller";
import { authenticate, authorize } from "../middleware/auth.middleware";

const router = Router();
router.post(
    "/",
    authenticate,
    authorize("patient"),
    createAppointmentController
);
export default router;
