
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { FileStorage } from "./storage.interface";

const uploadDirectory = path.resolve(
    process.env.UPLOAD_DIR || "uploads"
);

function resolveFile(storagePath: string): string {
    if (!/^[a-f0-9-]{36}\.(jpg|png|pdf)$/.test(storagePath)) {
        throw new Error("Invalid storage path");
    }

    return path.join(uploadDirectory, storagePath);
}

export class LocalStorage implements FileStorage {

    async save(
        buffer: Buffer,
        extension: string
    ): Promise<string> {

        if (!["jpg", "png", "pdf"].includes(extension)) {
            throw new Error("Unsupported file extension");
        }

        await fs.mkdir(uploadDirectory, {
            recursive: true,
            mode: 0o700
        });

        const filename = `${randomUUID()}.${extension}`;

        await fs.writeFile(
            resolveFile(filename),
            buffer,
            { mode: 0o600, flag: "wx" }
        );

        return filename;
    }

    async read(storagePath: string, signal?: AbortSignal): Promise<Buffer> {
        return fs.readFile(resolveFile(storagePath), { signal });
    }

    async delete(storagePath: string): Promise<void> {
        await fs.rm(resolveFile(storagePath), {
            force: true
        });
    }
}

export const storage = new LocalStorage();
