import { Request, Response, NextFunction} from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { pool } from "../config/database";
import { AppError } from "../utils/app-error";
export interface AuthRequest extends Request {
    user?: {
        id: string;
        version: number;
        role: "admin" | "doctor" | "patient";
    };
}
 const authenticateRequest = (allowPasswordSetup: boolean) => async (
    req: AuthRequest,
    _res: Response,
    next: NextFunction
 ) => {
    let claims: jwt.JwtPayload;
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")){
            throw new AppError ("Authentication required", 401, "UNAUTHORIZED");
        }
        const token = authHeader.split(" ")[1];
        if(!token) {
            throw new AppError("Authentication required", 401, "UNAUTHORIZED")
        }
        const decoded = jwt.verify(token, env.JWT_SECRET);
        if (
            typeof decoded === "string" ||
            typeof decoded.userId !== "string" ||
            !["admin", "doctor", "patient"].includes(decoded.role)
        ) {
            throw new AppError("Invalid access token", 401, "INVALID_TOKEN");
        }
        claims = decoded;
    } catch (error) {
        next(error instanceof AppError ? error : new AppError("Invalid or expired access token", 401, "INVALID_TOKEN"));
        return;
    }

    try {
        const { rows: [user] } = await pool.query(
            "SELECT id, role, token_version, must_change_password FROM users WHERE id = $1",
            [claims.userId]
        );
        if (!user || user.role !== claims.role || user.token_version !== (claims.version ?? 0)) {
            throw new AppError("Invalid or expired access token", 401, "INVALID_TOKEN");
        }
        if (user.must_change_password && !allowPasswordSetup) {
            throw new AppError("Set your own password to continue", 403, "PASSWORD_SETUP_REQUIRED");
        }
        req.user = { id: user.id, role: user.role, version: user.token_version };
        next();
    } catch (error) {
        next(error);
    }
 };
 export const authenticate = authenticateRequest(false);
 export const authenticatePasswordAccess = authenticateRequest(true);
 export const authorize = (...roles: Array<"admin" | "doctor" | "patient">) => {
    return (req: AuthRequest, _res: Response, next: NextFunction) => {
        if (!req.user || !roles.includes(req.user.role)){
            next(new AppError("Access denied", 403, "FORBIDDEN"));
            return;
        }
        next();
    };
 };