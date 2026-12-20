/* Utilitas format tanggal, waktu, angka, dan kunci ayat (mengikuti bahasa aplikasi) */

import { getLanguage, t, type Language } from '../i18n/index.ts';

type LocaleFormat = {
    monthsShort: string[];
    monthsLong: string[];
    weekdaysShort: string[];
    weekdaysLong: string[];
    decimal: string;
    thousands: string;
    clock: string;
};

const LOCALES: Record<Language, LocaleFormat> = {
    id: {
        monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
        monthsLong: [
            'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
        ],
        weekdaysShort: ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
        weekdaysLong: ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
        decimal: ',',
        thousands: '.',
        clock: '.',
    },
    ms: {
        monthsShort: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'],
        monthsLong: [
            'Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun',
            'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember',
        ],
        weekdaysShort: ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'],
        weekdaysLong: ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'],
        decimal: '.',
        thousands: ',',
        clock: ':',
    },
};

const locale = () => LOCALES[getLanguage()];

function zoneFormatter(timeZone: string): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

// Sama dengan bawaan `settings.timezone` di backend; diganti setelah pengaturan dimuat
let zone = zoneFormatter('Asia/Jakarta');

/** Pakai zona waktu pengaturan agar tanggal di layar sama dengan hitungan backend. */
export function setTimeZone(timeZone: string): void {
    try {
        zone = zoneFormatter(timeZone);
    } catch (err) {
        console.error(`Zona waktu "${timeZone}" tidak dikenali tampilan; zona sebelumnya tetap dipakai.`, err);
    }
}

/** Tanggal dan jam suatu saat menurut zona waktu pengaturan. */
function zoned(instant: Date): { date: string; time: string } | null {
    if (Number.isNaN(instant.getTime())) return null;
    const part = Object.fromEntries(zone.formatToParts(instant).map((p) => [p.type, p.value]));
    return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}${locale().clock}${part.minute}` };
}

function calendarISO(date: Date): string {
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${m}-${d}`;
}

export function localTodayISO(now: Date = new Date()): string {
    return zoned(now)?.date ?? '';
}

export function parseLocalDate(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, delta: number): string {
    const dt = parseLocalDate(iso);
    dt.setDate(dt.getDate() + delta);
    return calendarISO(dt);
}

export function diffDays(fromIso: string, toIso: string): number {
    const a = parseLocalDate(fromIso).getTime();
    const b = parseLocalDate(toIso).getTime();
    return Math.round((b - a) / 86_400_000);
}

export function shiftMonth(ym: string, delta: number): string {
    const [y, m] = ym.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1 + delta, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(ym: string): string {
    const [y, m] = ym.split('-').map(Number);
    return `${locale().monthsLong[(m || 1) - 1]} ${y}`;
}

/** Tanggal setempat: stempel waktu dikonversi ke zona waktu pengaturan, tanggal polos dipakai apa adanya. */
export function localDatePart(value: string): string {
    return (value.includes('T') && zoned(new Date(value))?.date) || value.slice(0, 10);
}

/** Contoh: "19 Des 2026" */
export function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const dt = parseLocalDate(localDatePart(iso));
    if (Number.isNaN(dt.getTime())) return '—';
    return `${dt.getDate()} ${locale().monthsShort[dt.getMonth()]} ${dt.getFullYear()}`;
}

/** Contoh: "Sab, 19 Des 2026" */
export function formatDateShortDay(iso: string | null | undefined): string {
    if (!iso) return '—';
    const dt = parseLocalDate(localDatePart(iso));
    if (Number.isNaN(dt.getTime())) return '—';
    return `${locale().weekdaysShort[dt.getDay()]}, ${dt.getDate()} ${locale().monthsShort[dt.getMonth()]} ${dt.getFullYear()}`;
}

/** Contoh: "Sab, 19 Des" */
export function formatDayMonth(iso: string | null | undefined, todayIso?: string): string {
    if (!iso) return '—';
    const part = localDatePart(iso);
    if (todayIso && part === todayIso) return t('Hari ini');
    const dt = parseLocalDate(part);
    if (Number.isNaN(dt.getTime())) return '—';
    return `${locale().weekdaysShort[dt.getDay()]}, ${dt.getDate()} ${locale().monthsShort[dt.getMonth()]}`;
}

/** Contoh: "Sabtu, 19 Desember 2026" */
export function formatDateLong(iso: string | null | undefined): string {
    if (!iso) return '—';
    const dt = parseLocalDate(localDatePart(iso));
    if (Number.isNaN(dt.getTime())) return '—';
    return `${locale().weekdaysLong[dt.getDay()]}, ${dt.getDate()} ${locale().monthsLong[dt.getMonth()]} ${dt.getFullYear()}`;
}

/** Contoh: "19 Des" */
export function formatCompactDayMonth(iso: string): string {
    const dt = parseLocalDate(localDatePart(iso));
    if (Number.isNaN(dt.getTime())) return '—';
    return `${dt.getDate()} ${locale().monthsShort[dt.getMonth()]}`;
}

/** Contoh: "06.52" dari ISO timestamp UTC atau Date */
export function formatTime(input: string | Date | null | undefined): string {
    if (!input) return '—';
    return zoned(typeof input === 'string' ? new Date(input) : input)?.time ?? '—';
}

/** Contoh: "18 Des 2026, 21.10" */
export function formatDateTime(ts: string | null | undefined): string {
    if (!ts) return '—';
    const at = zoned(new Date(ts));
    return at ? `${formatDate(at.date)}, ${at.time}` : '—';
}

/** Contoh: "18 Des, 21.10" */
export function formatDateTimeShort(ts: string | null | undefined): string {
    if (!ts) return '—';
    const at = zoned(new Date(ts));
    return at ? `${formatCompactDayMonth(at.date)}, ${at.time}` : '—';
}

/** Format desimal string menurut bahasa aplikasi, dalam Bahasa Indonesia mis. "87.50" -> "87,50", trimZeros: "87.50" -> "87,5" */
export function formatDecimal(val: string | number | null | undefined, options?: { trimZeros?: boolean; decimals?: number }): string {
    if (val === null || val === undefined || val === '') return '—';
    const str = typeof val === 'number' ? String(val) : val.trim();
    if (!str || Number.isNaN(Number(str))) return '—';
    let normalized = str;
    if (options?.decimals !== undefined) {
        normalized = Number(str).toFixed(options.decimals);
    }
    if (options?.trimZeros && normalized.includes('.')) {
        normalized = normalized.replace(/\.?0+$/, '');
    }
    const [intPart, decPart] = normalized.split('.');
    const sign = intPart.startsWith('-') ? '−' : '';
    const digits = intPart.replace(/^-/, '');
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, locale().thousands);
    return decPart !== undefined && decPart !== '' ? `${sign}${grouped}${locale().decimal}${decPart}` : `${sign}${grouped}`;
}

export function formatInteger(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return formatDecimal(Math.trunc(val));
}

/** Perkiraan halaman, selalu memakai tanda ≈ */
export function formatApproxPages(pages: string | null | undefined): string {
    if (!pages) return '—';
    return t('≈ {0} hlm', formatDecimal(pages, { trimZeros: true }));
}

/** Parse kunci ayat "2:255" -> { surah: 2, ayah: 255 } */
export function parseAyahKey(key: string | null | undefined): { surah: number; ayah: number } | null {
    if (!key) return null;
    const match = /^(\d+):(\d+)$/.exec(key.trim());
    if (!match) return null;
    const surah = Number(match[1]);
    const ayah = Number(match[2]);
    if (surah < 1 || surah > 114 || ayah < 1) return null;
    return { surah, ayah };
}

export function makeAyahKey(surah: number, ayah: number): string {
    return `${surah}:${ayah}`;
}

export function compareAyahKeys(a: string, b: string): number {
    const pa = parseAyahKey(a);
    const pb = parseAyahKey(b);
    if (!pa || !pb) return a.localeCompare(b);
    if (pa.surah !== pb.surah) return pa.surah - pb.surah;
    return pa.ayah - pb.ayah;
}

/** Rentang awal pekan berdasarkan pengaturan weekStartsOn */
export function weekBounds(isoDate: string, weekStartsOn: 'monday' | 'saturday' | 'sunday'): { from: string; to: string } {
    const dt = parseLocalDate(isoDate);
    const jsDay = dt.getDay(); // 0=Ahad..6=Sabtu
    const startJs = weekStartsOn === 'monday' ? 1 : weekStartsOn === 'saturday' ? 6 : 0;
    const offset = (jsDay - startJs + 7) % 7;
    const from = addDays(isoDate, -offset);
    const to = addDays(from, 6);
    return { from, to };
}

export function monthBounds(isoDate: string): { from: string; to: string } {
    const [y, m] = isoDate.slice(0, 10).split('-').map(Number);
    const from = `${y}-${String(m).padStart(2, '0')}-01`;
    const last = new Date(y, m, 0).getDate();
    const to = `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
    return { from, to };
}

export function periodLabel(from: string, to: string): string {
    const a = parseLocalDate(from);
    const b = parseLocalDate(to);
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
        if (a.getDate() === b.getDate()) return formatDate(from);
        return `${a.getDate()}–${b.getDate()} ${locale().monthsShort[b.getMonth()]} ${b.getFullYear()}`;
    }
    if (a.getFullYear() === b.getFullYear()) {
        return `${a.getDate()} ${locale().monthsShort[a.getMonth()]} – ${b.getDate()} ${locale().monthsShort[b.getMonth()]} ${b.getFullYear()}`;
    }
    return `${formatDate(from)} – ${formatDate(to)}`;
}

export function weekdayName(isoWeekday: number): string {
    // ISO 1=Senin .. 7=Ahad
    if (isoWeekday < 1 || isoWeekday > 7) return '—';
    return locale().weekdaysLong[isoWeekday % 7];
}

/** Urutan hari ISO (1=Senin .. 7=Ahad) mulai dari awal pekan pilihan guru. */
export function weekdayOrder(weekStartsOn: 'monday' | 'saturday' | 'sunday'): number[] {
    const first = weekStartsOn === 'monday' ? 1 : weekStartsOn === 'saturday' ? 6 : 7;
    return Array.from({ length: 7 }, (_, i) => ((first - 1 + i) % 7) + 1);
}

export function isoWeekdayOf(isoDate: string): number {
    const js = parseLocalDate(isoDate).getDay();
    return js === 0 ? 7 : js;
}

export function getInitials(name: string): string {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('');
}

export function formatBytes(bytes: number | null | undefined): string {
    if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${formatDecimal((bytes / 1024).toFixed(1), { trimZeros: true })} KB`;
    return `${formatDecimal((bytes / (1024 * 1024)).toFixed(1), { trimZeros: true })} MB`;
}
