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

    const sendError = (
        status: number,
        code: string,
        message: string,
        details: unknown = null
    ) => {
        res.status(status).json({
            success: false,
            message,
            error: {
                code,
                message,
                details
            }
        });
    };

    if (error instanceof AppError) {
        sendError(
            error.statusCode,
            error.code,
            error.message
        );
        return;
    }

    if (error instanceof ZodError) {
        sendError(
            400,
            "VALIDATION_ERROR",
            "Validation failed",
            error.issues
        );
        return;
    }

    if (error instanceof multer.MulterError) {
        const tooLarge =
            error.code === "LIMIT_FILE_SIZE";

        sendError(
            tooLarge ? 413 : 400,
            error.code,
            tooLarge
                ? "Maximum file size is 5 MB"
                : "Invalid file upload"
        );
        return;
    }

    if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400
    ) {
        sendError(
            400,
            "INVALID_JSON",
            "Invalid JSON body"
        );
        return;
    }

    console.error(
        "Unhandled server error:",
        error instanceof Error
            ? error.name
            : "Unknown error"
    );

    sendError(
        500,
        "INTERNAL_SERVER_ERROR",
        "An unexpected error occurred"
    );
};
