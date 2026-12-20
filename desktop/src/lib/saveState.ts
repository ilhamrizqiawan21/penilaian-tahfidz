import { t } from '../i18n/index.ts';

/* Reducer status simpan otomatis untuk Lembar penilaian (layar 04) */

export type SaveStatus =
    | { phase: 'idle' }
    | { phase: 'dirty' }
    | { phase: 'saving' }
    | { phase: 'saved'; at: string }
    | { phase: 'error'; message: string }
    | { phase: 'conflict'; message: string };

export type SaveEvent =
    | { type: 'CHANGE' }
    | { type: 'START_SAVE' }
    | { type: 'SAVE_SUCCESS'; at: string; stillDirty?: boolean }
    | { type: 'SAVE_ERROR'; message: string }
    | { type: 'SAVE_CONFLICT'; message: string }
    | { type: 'RESET_SAVED'; at: string };

export const initialSaveState: SaveStatus = { phase: 'idle' };

export function saveStateReducer(state: SaveStatus, event: SaveEvent): SaveStatus {
    switch (event.type) {
        case 'CHANGE':
            if (state.phase === 'conflict') return state;
            return { phase: 'dirty' };
        case 'START_SAVE':
            return { phase: 'saving' };
        case 'SAVE_SUCCESS':
            if (event.stillDirty) return { phase: 'dirty' };
            return { phase: 'saved', at: event.at };
        case 'SAVE_ERROR':
            return { phase: 'error', message: event.message };
        case 'SAVE_CONFLICT':
            return { phase: 'conflict', message: event.message };
        case 'RESET_SAVED':
            return { phase: 'saved', at: event.at };
        default:
            return state;
    }
}

export function formatSaveStatusText(state: SaveStatus): string {
    switch (state.phase) {
        case 'idle':
            return t('Belum ada perubahan');
        case 'dirty':
            return t('Perubahan belum disimpan');
        case 'saving':
            return t('Menyimpan…');
        case 'saved':
            return t('Tersimpan {0}', state.at);
        case 'error':
            return t('Gagal menyimpan');
        case 'conflict':
            return t('Perlu muat ulang');
    }
}

export type FlushDraftOptions = {
    getInFlight: () => Promise<number | null> | null;
    isDirty: () => boolean;
    hasSaveError: () => boolean;
    save: () => Promise<number | null>;
    getCurrentRevision: () => number;
    maxAttempts?: number;
};

/**
 * Tunggu simpan draf yang sedang berjalan dan ulangi simpan bila masih ada
 * perubahan baru sebelum finalisasi. Mengembalikan lockVersion terbaru, atau
 * null bila simpan gagal / melebihi batas percobaan.
 */
export async function flushDraftBeforeFinalize(options: FlushDraftOptions): Promise<number | null> {
    const maxAttempts = options.maxAttempts ?? 10;
    let rev = options.getCurrentRevision();

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const inFlight = options.getInFlight();
        if (inFlight) {
            const waited = await inFlight;
            if (waited === null) return null;
            rev = waited;
            continue;
        }
        if (options.isDirty() || (attempt === 0 && options.hasSaveError())) {
            const saved = await options.save();
            if (saved === null) return null;
            rev = saved;
            continue;
        }
        return rev;
    }

    return null;
}
