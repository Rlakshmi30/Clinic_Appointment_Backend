
import { Router } from "express";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware";

import { getMonthlyReport } from
    "../controllers/report.controller";

const router = Router();

router.get(
    "/monthly",
    authenticate,
    authorize("admin"),
    getMonthlyReport
);

export default router;
