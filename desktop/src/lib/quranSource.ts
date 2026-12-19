export const QURAN_SOURCE = 'Teks Uthmani dari Tanzil Project · tanzil.net';

/** Naskah lisensi tanpa tanda komentar berkas asalnya; kata-katanya tidak diubah. */
export function readableNotice(notice: string): string {
    return notice
        .split('\n')
        .map((line) => line.replace(/^#+ ?/, '').trimEnd())
        .filter((line) => !/^=+$/.test(line.trim()))
        .join('\n')
        .trim();
}
