import type { Word } from '../api/types';

/** Memisahkan basmalah pembuka surah (hiasan) dari kata-kata ayat yang dinilai. */
export function splitOpening(words: Word[]): { opening: string; body: Word[] } {
    const opening = words.filter((w) => w.kind === 'decoration').map((w) => w.text).join(' ');
    return { opening, body: words.filter((w) => w.kind !== 'decoration') };
}
