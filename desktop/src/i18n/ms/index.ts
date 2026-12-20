/*
 * Kamus Bahasa Melayu (Malaysia). Istilah tetap:
 * santri = pelajar, wali = penjaga, setor = hantar, setoran = bacaan, hafalan = hafazan,
 * nilai = markah, predikat = gred, rekap = ringkasan, cadangan = sandaran, pekan = minggu.
 */
import { UMUM } from './umum.ts';
import { HALAQAH } from './halaqah.ts';
import { PERSIAPAN } from './persiapan.ts';
import { LAINNYA } from './lainnya.ts';
import { BACKEND } from './backend.ts';

export const PARTS: Record<string, string>[] = [UMUM, HALAQAH, PERSIAPAN, LAINNYA, BACKEND];

export const MS: Record<string, string> = Object.assign({}, ...PARTS);
