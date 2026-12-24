import { isDocumentUri } from '../api/client.ts';
import { t } from '../i18n/index.ts';

/** Nama berkas untuk layar. Alamat dokumen Android tidak bermakna bagi guru. */
export function fileLabel(path: string): string {
    // Salinan sementara di Android (RESTORE_DIR di documents.rs) cukup disebut namanya.
    if (path.includes('/berkas-pulih/')) return path.split('/').pop() ?? path;
    if (!isDocumentUri(path)) return path;
    let last = path;
    try {
        last = decodeURIComponent(path);
    } catch {
        // Alamat yang tidak bisa diurai tetap tampil sebagai berkas terpilih.
    }
    const name = last.split(/[/:]/).pop() ?? '';
    return name.endsWith('.mtbackup') ? name : t('Berkas pilihan Anda');
}

/** Hanya jalur lengkap yang bisa dibuka lagi; riwayat cadangan di Android menyimpan nama berkasnya saja. */
export const isReopenable = (path: string) => /^(?:[/\\]|[a-z]:[/\\])/i.test(path);
