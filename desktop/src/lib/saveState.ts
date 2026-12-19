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
            return 'Belum ada perubahan';
        case 'dirty':
            return 'Perubahan belum disimpan';
        case 'saving':
            return 'Menyimpan…';
        case 'saved':
            return `Tersimpan ${state.at}`;
        case 'error':
            return 'Gagal menyimpan';
        case 'conflict':
            return 'Perlu muat ulang';
    }
}
