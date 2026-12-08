
import { Router } from "express";

import { healthController } from
    "../controllers/health.controller.js";

import doctorRouter from "./doctor.routes";
import appointmentRouter from "./appointment.routes";
import dashboardRouter from "./dashboard.routes";
import consultationRouter from "./consultation.routes";
import reportRouter from "./report.routes";
import prescriptionRouter from "./prescription.routes";

const router = Router();

router.get("/health", healthController);

router.use("/doctors", doctorRouter);
router.use("/appointments", appointmentRouter);
router.use("/dashboard", dashboardRouter);
router.use("/consultations", consultationRouter);
router.use("/reports", reportRouter);
router.use("/prescriptions", prescriptionRouter);

export default router;
