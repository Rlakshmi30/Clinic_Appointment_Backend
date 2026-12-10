import { Router } from "express";
import multer from "multer";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

import {
    uploadPrescription,
    getPrescriptions,
    getPrescription,
    downloadPrescription,
    deletePrescription,
    retryPrescription,
    attachPrescription,
    getAppointmentPrescriptions
} from "../controllers/prescription.controller";

const router = Router();
router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 2,
        parts: 3
    }
});

router.post(
    "/",
    authenticate,
    authorize("patient"),
    upload.single("file"),
    uploadPrescription
);

router.get(
    "/",
    authenticate,
    authorize("patient"),
    getPrescriptions
);

router.get(
    "/appointment/:appointmentId",
    authenticate,
    authorize("patient", "doctor"),
    getAppointmentPrescriptions
);

router.post(
    "/attach/:appointmentId",
    authenticate,
    authorize("patient"),
    attachPrescription
);

router.get(
    "/:id",
    authenticate,
    authorize("patient", "doctor"),
    getPrescription
);

router.get(
    "/:id/download",
    authenticate,
    authorize("patient", "doctor"),
    downloadPrescription
);


router.post(
    "/:id/retry",
    authenticate,
    authorize("patient"),
    retryPrescription
);

router.delete(
    "/:id",
    authenticate,
    authorize("patient"),
    deletePrescription
);

export default router;