/* Pilihan zona waktu untuk persiapan awal dan Pengaturan */

const DEFAULT_TIME_ZONE = 'Asia/Jakarta';

export const COMMON_TIME_ZONES = [
    { value: DEFAULT_TIME_ZONE, label: 'Jakarta (WIB)' },
    { value: 'Asia/Makassar', label: 'Makassar (WITA)' },
    { value: 'Asia/Jayapura', label: 'Jayapura (WIT)' },
    { value: 'Asia/Kuala_Lumpur', label: 'Kuala Lumpur' },
    { value: 'Asia/Singapore', label: 'Singapura' },
    { value: 'Asia/Brunei', label: 'Brunei' },
];

const readDeviceZone = (): string | undefined => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Zona waktu komputer, atau Jakarta bila WebView tidak mengetahuinya. */
export function deviceTimeZone(read: () => string | undefined = readDeviceZone): string {
    try {
        return read() || DEFAULT_TIME_ZONE;
    } catch {
        return DEFAULT_TIME_ZONE;
    }
}

/** Zona selain pilihan umum. Zona terpilih selalu disertakan agar tidak hilang dari daftar. */
export function otherTimeZones(selected: string): string[] {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
    const all = new Set([...(intl.supportedValuesOf?.('timeZone') ?? []), selected]);
    return [...all].filter((zone) => !COMMON_TIME_ZONES.some((z) => z.value === zone)).sort();
}
