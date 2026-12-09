
export interface FileStorage {
    save(buffer: Buffer, extension: string): Promise<string>;

    read(storagePath: string, signal?: AbortSignal): Promise<Buffer>;

    delete(storagePath: string): Promise<void>;
}
