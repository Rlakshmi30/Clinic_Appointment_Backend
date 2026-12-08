
import type {
    Request,
    Response,
    NextFunction
} from "express";

import { ZodError } from "zod";
import multer from "multer";

import { AppError } from "../utils/app-error";

export const errorMiddleware = (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction
) => {

    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            success: false,
            message: error.message,
            error: {
                code: error.code,
                message: error.message
            }
        });
        return;
    }

    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.issues
        });
        return;
    }

    if (error instanceof multer.MulterError) {
        const tooLarge =
            error.code === "LIMIT_FILE_SIZE";

        res.status(tooLarge ? 413 : 400).json({
            success: false,
            message: tooLarge
                ? "Maximum file size is 5 MB"
                : "Invalid file upload",
            code: error.code
        });
        return;
    }

    if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid JSON body"
        });
        return;
    }

    console.error(
        "Unhandled server error:",
        error instanceof Error
            ? error.name
            : "Unknown error"
    );

    res.status(500).json({
        success: false,
        message: "An unexpected error occurred",
        error: {
            code: "INTERNAL_SERVER_ERROR"
        }
    });
};
