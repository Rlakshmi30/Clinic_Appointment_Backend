
import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth.routes";
import apiRoutes from "./routes/index";

import { checkDatabaseConnection } from
    "./config/database";

import { errorMiddleware } from
    "./middleware/error.middleware";

const app = express();

const PORT = Number(process.env.PORT || 8000);

const FRONTEND_URL =
    process.env.FRONTEND_URL ||
    "http://localhost:5173";

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
    origin: FRONTEND_URL,
    credentials: true,
    methods: [
        "GET", "POST", "PUT",
        "PATCH", "DELETE", "OPTIONS"
    ],
    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ]
}));

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Try again later."
    }
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many login attempts. Try again later."
    }
});

app.use("/api/v1", generalLimiter);

app.use("/api/v1/auth/login", loginLimiter);

app.use("/api/v1/auth", authRoutes);

app.use("/api/v1", apiRoutes);

app.get("/health", async (_req, res, next) => {
    try {
        await checkDatabaseConnection();

        res.json({
            success: true,
            message: "ClinicCare API is running"
        });
    } catch (error) {
        next(error);
    }
});

app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

app.use(errorMiddleware);

app.listen(PORT, "0.0.0.0", () => {
    console.log(
        `ClinicCare API running on port ${PORT}`
    );
});

export default app;
