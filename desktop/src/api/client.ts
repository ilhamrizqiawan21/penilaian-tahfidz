import { invoke } from '@tauri-apps/api/core';

/** Error dari backend Rust, sudah berupa pesan berbahasa Indonesia untuk ditampilkan. */
export class ApiError extends Error {
    constructor(message: string, readonly command: string) {
        super(message);
        this.name = 'ApiError';
    }
}

/** Satu-satunya pintu ke backend: memanggil command Tauri dan menyeragamkan error. */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
    try {
        return await invoke<T>(command, args);
    } catch (error) {
        const message = typeof error === 'string' ? error : error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.';
        throw new ApiError(message, command);
    }
}

export type AppInfo = {
    appName: string;
    version: string;
    schemaVersion: number;
    dataPath: string;
};

export const getAppInfo = () => call<AppInfo>('app_info');
