import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_DELAY_MS = 800;

/** Isian teks yang tersimpan setelah jeda mengetik, saat fokus pindah, atau saat layar ditutup. */
export function useAutosaveText(saved: string, save: (value: string) => Promise<void>) {
    const [draft, setDraft] = useState<string | null>(null);
    const pending = useRef<string | null>(null);
    const timer = useRef<number | undefined>(undefined);
    const latest = useRef({ saved, save });

    useEffect(() => {
        latest.current = { saved, save };
    });

    const flush = useCallback(() => {
        window.clearTimeout(timer.current);
        const value = pending.current?.trim();
        pending.current = null;
        if (value === undefined || value === latest.current.saved) return;
        void latest.current.save(value);
    }, []);

    useEffect(() => flush, [flush]);

    const change = (value: string) => {
        setDraft(value);
        pending.current = value;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
    };

    return { value: draft ?? saved, change, flush };
}
