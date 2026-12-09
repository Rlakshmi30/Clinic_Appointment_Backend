import { Router } from "express";
import rateLimit from "express-rate-limit";
import { login, register, refresh, logout, getMe, changePassword } from "../controllers/auth.controller";
import { loginSchema, registerSchema } from "../validators/auth.validators";
import { authenticatePasswordAccess } from "../middleware/auth.middleware";
const router = Router();

const emailLoginLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) =>
        String(req.body.email).trim().toLowerCase(),
    message: {
        success: false,
        message: "Too many login attempts. Try again later.",
        error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many login attempts. Try again later.",
            details: null
        }
    }
});
router.post("/login", (req, res, next) => {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid login details",
            error: {
                code: "VALIDATION_ERROR",
                message: "Invalid login details",
                details: validation.error.flatten().fieldErrors,

            },
        });
    }
    req.body = validation.data;
    next();
},
    emailLoginLimiter,
    login
);
router.post(
    "/register",
    (req, res, next) => {
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid registration details",
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Invalid registration details",
                    details: validation.error.flatten().fieldErrors,
                },
            });
        }
        req.body = validation.data;
        next();
    },
    register
);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", authenticatePasswordAccess, getMe);
const passwordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many password attempts. Try again later.",
        error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many password attempts. Try again later.",
            details: null
        }
    },
});
router.patch("/password", authenticatePasswordAccess, passwordLimiter, changePassword);
export default router;



