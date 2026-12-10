
import { storage } from "../storage/local.storage";

import { prescriptionRepository } from
    "../repositories/prescription.repository";

import { AppError } from "../utils/app-error";

function detectFileType(buffer: Buffer) {

    if (
        buffer.length >= 3 &&
        buffer.subarray(0, 3).equals(
            Buffer.from([0xff, 0xd8, 0xff])
        )
    ) {
        return {
            extension: "jpg",
            mimeType: "image/jpeg"
        };
    }

    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
            Buffer.from([
                0x89, 0x50, 0x4e, 0x47,
                0x0d, 0x0a, 0x1a, 0x0a
            ])
        )
    ) {
        return {
            extension: "png",
            mimeType: "image/png"
        };
    }

    if (
        buffer.subarray(0, 5).toString() === "%PDF-"
    ) {
        return {
            extension: "pdf",
            mimeType: "application/pdf"
        };
    }

    throw new AppError(
        "Only valid JPG, PNG and PDF files are allowed",
        400,
        "INVALID_FILE_TYPE"
    );
}

export const prescriptionService = {

    async upload(
        userId: string,
        file: Express.Multer.File,
        title?: string,
        prescriptionDate?: string
    ) {
        if (!file.size || file.size > 5 * 1024 * 1024) {
            throw new AppError(
                "File must be between 1 byte and 5 MB",
                400
            );
        }

        const type = detectFileType(file.buffer);

        if (file.mimetype !== type.mimeType) {
            throw new AppError(
                "File content does not match its type",
                400
            );
        }

        const storagePath = await storage.save(
            file.buffer,
            type.extension
        );

        try {
            return await prescriptionRepository.create(
                userId,
                {
                    title,
                    prescriptionDate,
                    originalFilename: file.originalname,
                    storagePath,
                    mimeType: type.mimeType,
                    fileSize: file.size
                }
            );

        } catch (error) {
            await storage.delete(storagePath);
            throw error;
        }
    },

    async download(
        id: string,
        userId: string,
        role: string
    ) {
        const prescription =
            await prescriptionRepository.getById(
                id, userId, role
            );

        const buffer = await storage.read(
            prescription.storage_path
        );

        return { prescription, buffer };
    },


    async retry(id: string, userId: string) {
        return prescriptionRepository.retry(id, userId);
    },

    async remove(id: string, userId: string) {
        const storagePath =
            await prescriptionRepository.remove(
                id, userId
            );

        await storage.delete(storagePath);
    }
};
