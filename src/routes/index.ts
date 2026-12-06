import { Router } from "express";
import { healthController } from "../controllers/health.controller.js";
import  doctorRouter from "./doctor.routes";
import appointmentRouter from "./appointment.routes";
import dashboardRouter from "./dashboard.routes";


const router = Router();
router.get("/health", healthController);
router.use("/doctors", doctorRouter);
router.use("/appointments", appointmentRouter);
router.use("/dashboard", dashboardRouter);
export default router;  