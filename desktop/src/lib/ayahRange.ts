import type { AyahRange, SurahInfo } from '../api/types';
import { makeAyahKey, parseAyahKey } from './format.ts';

/** Batas ayat per panggilan `quran_ayahs`. */
export const MAX_AYAHS_PER_REQUEST = 300;

/** Pecah rentang (boleh lintas surah) menjadi potongan berurutan berisi paling banyak `size` ayat. */
export function splitAyahRange(
    range: AyahRange,
    surahs: Pick<SurahInfo, 'number' | 'ayahCount'>[],
    size = MAX_AYAHS_PER_REQUEST,
): AyahRange[] {
    const start = parseAyahKey(range.start);
    const end = parseAyahKey(range.end);
    if (!start || !end) return [range];

    const chunks: AyahRange[] = [];
    let chunkStart = range.start;
    let room = size;
    for (let surah = start.surah; surah <= end.surah; surah++) {
        const count = surahs.find((s) => s.number === surah)?.ayahCount;
        if (count === undefined) return [range];
        const last = surah === end.surah ? end.ayah : count;
        let next = surah === start.surah ? start.ayah : 1;
        while (next <= last) {
            if (room === size) chunkStart = makeAyahKey(surah, next);
            const taken = Math.min(room, last - next + 1);
            next += taken;
            room -= taken;
            if (room === 0) {
                chunks.push({ start: chunkStart, end: makeAyahKey(surah, next - 1) });
                room = size;
            }
        }
    }
    if (room < size) chunks.push({ start: chunkStart, end: range.end });
    return chunks;
}
