import { Router } from "express";
import { healthController } from "../controllers/health.controller.js";
import  doctorRouter from "./doctor.routes";
import appointmentRouter from "./appointment.routes";


const router = Router();
router.get("/health", healthController);
router.use("/doctors", doctorRouter);
router.use("/appointments", appointmentRouter);
export default router;  