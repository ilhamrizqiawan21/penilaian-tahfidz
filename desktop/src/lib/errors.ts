import { ApiError } from '../api/client';
import { msg, t } from '../i18n/index.ts';

export type ErrorAdvice = {
    code: ApiError['code'];
    message: string;
    detail?: string;
    fields?: Record<string, string>;
    current?: unknown;
    shouldOpenSetup?: boolean;
    shouldReloadList?: boolean;
};

/** Pemetaan ApiError sesuai docs/desktop/HANDOFF_FRONTEND.md */
export function describeApiError(error: unknown): ErrorAdvice {
    if (error instanceof ApiError) {
        switch (error.code) {
            case 'validation':
                return {
                    code: 'validation',
                    message: error.message,
                    fields: error.fields,
                };
            case 'not_found':
                return {
                    code: 'not_found',
                    message: error.message,
                    detail: t('Data sudah tidak tersedia. Daftar sudah dimuat ulang.'),
                    shouldReloadList: true,
                };
            case 'conflict':
                return {
                    code: 'conflict',
                    message: error.message,
                    detail: t('Isian Anda tetap aman. Bandingkan dengan data terbaru sebelum memuat ulang.'),
                    current: error.current,
                };
            case 'invalid_state':
                return {
                    code: 'invalid_state',
                    message: error.message,
                    shouldReloadList: true,
                };
            case 'quran_not_ready':
                return {
                    code: 'quran_not_ready',
                    message: error.message,
                    detail: t('Teks Al-Qur’an belum siap. Buka halaman persiapan untuk memeriksanya.'),
                    shouldOpenSetup: true,
                };
            case 'io':
                return {
                    code: 'io',
                    message: error.message,
                    detail: t('Pastikan foldernya masih ada dan bisa dibuka, atau pilih lokasi lain.'),
                };
            case 'internal':
            default:
                return {
                    code: 'internal',
                    message: error.message || t('Terjadi kesalahan pada aplikasi.'),
                    detail: t('Buat cadangan data sebelum melanjutkan.'),
                };
        }
    }
    if (error instanceof Error) {
        return {
            code: 'internal',
            message: error.message || t('Terjadi kesalahan pada aplikasi.'),
            detail: t('Buat cadangan data sebelum melanjutkan.'),
        };
    }
    return {
        code: 'internal',
        message: t('Terjadi kesalahan yang tidak diketahui.'),
        detail: t('Buat cadangan data sebelum melanjutkan.'),
    };
}

export function fieldError(fields: Record<string, string> | undefined, key: string): string | undefined {
    if (!fields) return undefined;
    return fields[key];
}

export function formatBackupErrorCode(code: string | null): string {
    if (!code) return t('Tidak diketahui');
    const map: Record<string, string> = {
        wrong_password: t('Kata sandi salah'),
        corrupt: t('Berkas cadangan rusak'),
        incompatible_schema: t('Dibuat oleh versi aplikasi yang berbeda'),
        io: t('Gagal membaca atau menulis berkas'),
        cancelled: t('Dibatalkan'),
    };
    return map[code] ?? code;
}

const GENERIC_FIELD_MESSAGE = msg('Isian tidak valid.');

/** Satu kalimat galat untuk layar tanpa pesan per isian. Alasan dari isian didahulukan bila spesifik. */
export function errorText(error: unknown): string {
    const advice = describeApiError(error);
    const reasons = Object.values(advice.fields ?? {}).filter((m) => m !== t(GENERIC_FIELD_MESSAGE));
    return reasons.length > 0 ? reasons.join(' ') : advice.message;
}
