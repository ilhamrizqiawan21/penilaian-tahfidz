/*
 * Teks Indonesia adalah kuncinya: t('Simpan') tampil apa adanya dalam Bahasa Indonesia
 * dan dicari di kamus src/i18n/ms untuk Bahasa Melayu.
 */
import { MS } from './ms/index.ts';

export type Language = 'id' | 'ms';

export const LANGUAGES: { value: Language; label: string }[] = [
    { value: 'id', label: 'Bahasa Indonesia' },
    { value: 'ms', label: 'Bahasa Melayu' },
];

const has = (key: string) => Object.prototype.hasOwnProperty.call(MS, key);

let current: Language = 'id';

/** Dipanggil AppContext sebelum state pengaturan berubah, agar render berikutnya memakai bahasa baru. */
export function setLanguage(language: Language): void {
    current = language;
}

export function getLanguage(): Language {
    return current;
}

/** Menandai teks yang dibuat di luar komponen; terjemahkan dengan t() saat ditampilkan. */
export function msg(text: string): string {
    return text;
}

function fill(text: string, params: unknown[]): string {
    return text.replace(/\{(\d+)\}/g, (slot, i: string) => (Number(i) < params.length ? String(params[Number(i)]) : slot));
}

/** Terjemahan teks layar. Spasi di tepi dipertahankan; teks tanpa terjemahan tampil dalam Bahasa Indonesia. */
export function t(text: string, ...params: unknown[]): string {
    if (current === 'id') return fill(text, params);
    const key = text.trim();
    const translated = has(key) ? text.replace(key, () => MS[key]) : text;
    return fill(translated, params);
}

type Pattern = { key: string; match: RegExp };

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Kalimat backend yang memuat nama, mis. "Halaqah aktif bernama {0} sudah ada."
const PATTERNS: Pattern[] = Object.keys(MS)
    .filter((key) => /\{0\}/.test(key) && key.endsWith('.'))
    .map((key) => ({ key, match: new RegExp(`^${key.split(/\{\d+\}/).map(escapeRegExp).join('(.+)')}$`, 's') }));

/** Terjemahan kalimat jadi dari backend, termasuk yang sudah memuat nama atau angka. */
export function translateMessage(text: string): string {
    if (current === 'id' || has(text)) return t(text);
    for (const { key, match } of PATTERNS) {
        const found = match.exec(text);
        if (found) return t(key, ...found.slice(1));
    }
    return text;
}
