import { useCallback, useRef, useState } from 'react';
import { quran_ayahs, quran_surahs } from '../../api/client';
import type { Ayah, AyahRange } from '../../api/types';
import { splitAyahRange } from '../../lib/ayahRange';
import { describeApiError } from '../../lib/errors';

/** Ayat lembar penilaian, dimuat per potongan agar rentang panjang tetap dapat dibuka. */
export function useAyahPages() {
    const [ayahs, setAyahs] = useState<Ayah[]>([]);
    const [pending, setPending] = useState<AyahRange[]>([]);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState<string | null>(null);
    const sessionRef = useRef(0);

    const openRange = useCallback(async (range: AyahRange) => {
        const session = ++sessionRef.current;
        const [first, ...rest] = splitAyahRange(range, await quran_surahs());
        const list = await quran_ayahs({ range: first });
        if (session !== sessionRef.current) return;
        setAyahs(list);
        setPending(rest);
        setMoreError(null);
        setLoadingMore(false);
    }, []);

    const loadMore = async () => {
        const [next, ...rest] = pending;
        if (!next || loadingMore) return;
        const session = sessionRef.current;
        setLoadingMore(true);
        setMoreError(null);
        try {
            const list = await quran_ayahs({ range: next });
            if (session !== sessionRef.current) return;
            setAyahs((prev) => [...prev, ...list]);
            setPending(rest);
        } catch (err) {
            if (session === sessionRef.current) setMoreError(describeApiError(err).message);
        } finally {
            if (session === sessionRef.current) setLoadingMore(false);
        }
    };

    return { ayahs, hasMore: pending.length > 0, loadingMore, moreError, openRange, loadMore };
}
