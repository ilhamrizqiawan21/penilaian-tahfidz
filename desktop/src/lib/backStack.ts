/*
 * Tombol kembali Android menutup lembar teratas dulu, baru mundur ke halaman sebelumnya.
 * MainActivity.kt memanggil `window.closeTopLayer()` sebelum memakai riwayat halaman.
 */
const layers: (() => void)[] = [];

/** Daftarkan lembar yang sedang terbuka. Mengembalikan fungsi untuk melepasnya. */
export function pushLayer(onBack: () => void): () => void {
    // Pembungkus membuat tiap pendaftaran unik walau fungsinya sama.
    const layer = () => onBack();
    layers.push(layer);
    return () => {
        const index = layers.indexOf(layer);
        if (index >= 0) layers.splice(index, 1);
    };
}

/** Benar bila ada lembar terbuka, termasuk yang sedang menyimpan dan menolak ditutup. */
export function closeTopLayer(): boolean {
    const top: (() => void) | undefined = layers[layers.length - 1];
    top?.();
    return top !== undefined;
}
