
import type { Request, Response } from "express";

import { reportService } from
    "../services/report.service";

import { AppError } from "../utils/app-error";

export const getMonthlyReport = async (
    req: Request,
    res: Response
) => {
    const currentMonth = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit"
        }
    ).formatToParts(new Date());

    const year = currentMonth.find(
        p => p.type === "year"
    )?.value;

    const monthNumber = currentMonth.find(
        p => p.type === "month"
    )?.value;

    const month =
        req.query.month ?? `${year}-${monthNumber}`;

    if (
        typeof month !== "string" ||
        !/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)
    ) {
        throw new AppError(
            "Month must be in YYYY-MM format", 400
        );
    }

    const data =
        await reportService.getMonthlyReport(month);

    res.json({
        success: true,
        data
    });
};
