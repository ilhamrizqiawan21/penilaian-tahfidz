import { useSyncExternalStore } from 'react';

/** Kelas ukuran ponsel pada docs/DESIGN_RESPONSIVE.md bagian 6. */
const QUERY = '(max-width: 599px)';

function subscribe(onChange: () => void): () => void {
    const media = window.matchMedia(QUERY);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
}

export function usePhone(): boolean {
    return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
}
