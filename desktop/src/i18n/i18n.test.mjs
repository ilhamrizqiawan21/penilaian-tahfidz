import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { URL, fileURLToPath } from 'node:url';
import { setLanguage, t, translateMessage } from './index.ts';
import { MS, PARTS } from './ms/index.ts';
import { formatApproxPages, formatDateLong, formatDateShortDay, formatDecimal, formatTime, setTimeZone, weekdayName } from '../lib/format.ts';
import { formatSaveStatusText } from '../lib/saveState.ts';

afterEach(() => setLanguage('id'));

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (dir, ext) =>
    readdirSync(at(dir), { recursive: true })
        .filter((f) => ext.test(f) && !/test/i.test(f) && !f.startsWith('i18n'))
        .map((f) => readFileSync(at(`${dir}/${f}`), 'utf8'))
        .join('\n');
const unquote = (s) => s.replace(/\\(.)/g, '$1');
const slots = (s) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort();

test('bahasa Indonesia menampilkan teks asli dan Melayu memakai kamus', () => {
    assert.equal(t('Cari santri'), 'Cari santri');
    assert.equal(t('{0} ayat', 5), '5 ayat');
    setLanguage('ms');
    assert.equal(t('Cari santri'), 'Cari pelajar');
    assert.equal(t('Batalkan nilai {0}?', 'Ali $& {1}'), 'Batalkan markah Ali $& {1}?');
    assert.equal(t(' · Sudah keluar'), ' · Sudah berhenti');
    assert.equal(t('teks yang belum ada'), 'teks yang belum ada');
    assert.equal(t('toString'), 'toString');
});

test('setiap teks layar punya terjemahan Melayu', () => {
    const source = read('..', /\.tsx?$/);
    const keys = [...source.matchAll(/\b(?:t|msg)\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => unquote(m[1]).trim());
    assert.ok(keys.length > 600, `hanya ${keys.length} teks ditemukan`);
    assert.deepEqual([...new Set(keys)].filter((k) => !Object.hasOwn(MS, k)), []);
});

test('kamus tidak ganda, tidak kosong, dan sisipannya sama', () => {
    assert.equal(PARTS.reduce((n, p) => n + Object.keys(p).length, 0), Object.keys(MS).length);
    for (const [key, value] of Object.entries(MS)) {
        assert.ok(value.trim(), key);
        assert.deepEqual(slots(value), slots(key), key);
    }
});

test('setiap kalimat galat backend punya terjemahan Melayu', () => {
    const rust = read('../../core/src', /\.rs$/).split('#[cfg(test)]').join('\n') + read('../../src-tauri/src', /\.rs$/);
    const found = [
        ...rust.matchAll(/#\[error\("([^"{]+)"\)\]/g),
        ...rust.matchAll(/(?:ValidationError::new|reject|InvalidState|path_error|password_error)\((?:[^;"]*?(?:"[\w.]*",))?[^;"]*?"([A-Z][^"]+\.)"/g),
        ...rust.matchAll(/reason(?:: | = )"([^"]+)"/g),
        ...rust.matchAll(/"message":"([^"]+)"/g),
    ].map((m) => m[1].replace(/\{\}/g, '{0}'));
    assert.ok(found.length > 35, `hanya ${found.length} kalimat ditemukan`);
    assert.deepEqual([...new Set(found)].filter((k) => !Object.hasOwn(MS, k)), []);
});

test('kalimat backend yang memuat nama ikut diterjemahkan', () => {
    setLanguage('ms');
    assert.equal(translateMessage('Data tidak ditemukan.'), 'Data tidak ditemui.');
    assert.equal(translateMessage('Potongan nilai untuk Tajwid (a.b) belum diisi.'), 'Potongan markah untuk Tajwid (a.b) belum diisi.');
    assert.equal(translateMessage('Catatan bebas guru.'), 'Catatan bebas guru.');
});

test('tanggal, jam, dan angka mengikuti kebiasaan Malaysia', () => {
    setTimeZone('Asia/Jakarta');
    setLanguage('ms');
    assert.equal(formatDateLong('2026-08-20'), 'Khamis, 20 Ogos 2026');
    assert.equal(formatDateShortDay('2026-12-14'), 'Isn, 14 Dis 2026');
    assert.equal(formatDecimal('1234.50'), '1,234.50');
    assert.equal(formatApproxPages('1.5'), '≈ 1.5 m/s');
    assert.equal(formatTime('2026-12-18T23:52:00.000Z'), '06:52');
    assert.equal(weekdayName(5), 'Jumaat');
    assert.equal(formatSaveStatusText({ phase: 'error', message: '' }), 'Gagal disimpan');
});
