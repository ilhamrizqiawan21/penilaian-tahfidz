import { useSyncExternalStore } from 'react';

/**
 * Kelas ukuran ponsel pada docs/DESIGN_RESPONSIVE.md bagian 6, termasuk ponsel yang dimiringkan.
 * Tinggi yang dipakai adalah tinggi layar, bukan jendela, agar papan ketik tidak mengganti tata letak.
 * Harus sama dengan media query di styles/features/phone.css dan phone-lists.css.
 */
const QUERY = '(max-width: 599px), (max-device-height: 599px) and (pointer: coarse)';

function subscribe(onChange: () => void): () => void {
    const media = window.matchMedia(QUERY);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}

export function usePhone(): boolean {
    return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
}
