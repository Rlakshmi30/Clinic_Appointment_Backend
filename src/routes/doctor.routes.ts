import { Router } from "express";
import { createDoctorController, getAllDoctorsController } from "../controllers/doctor.controller";
import { authenticate, authorize } from "../middleware/auth.middleware";
const router = Router();
router.post("/", authenticate, authorize("admin"), createDoctorController);
router.get("/", authenticate, getAllDoctorsController);
export default router;