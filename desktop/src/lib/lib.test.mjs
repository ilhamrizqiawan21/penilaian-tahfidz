import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { test } from 'node:test';
import {
    addDays,
    compareAyahKeys,
    formatApproxPages,
    formatDate,
    formatDateLong,
    formatDateShortDay,
    formatDayMonth,
    formatDateTime,
    localDatePart,
    localTodayISO,
    setTimeZone,
    formatDecimal,
    formatTime,
    isoWeekdayOf,
    monthBounds,
    parseAyahKey,
    weekBounds,
    weekdayOrder,
} from './format.ts';
import { splitAyahRange } from './ayahRange.ts';
import { collectPages } from './pages.ts';
import { createUlid, isValidUlid } from './ulid.ts';
import { BACKUP_TABLE_LABELS } from './backupLabels.ts';
import { readableNotice } from './quranSource.ts';
import { parseTodayShortcut } from './shortcuts.ts';
import {
    flushDraftBeforeFinalize,
    formatSaveStatusText,
    initialSaveState,
    saveStateReducer,
} from './saveState.ts';

test('format tanggal dan angka mengikuti konvensi Indonesia', () => {
    assert.equal(formatDate('2026-12-19'), '19 Des 2026');
    assert.equal(formatDate(null), '—');
    assert.equal(formatDateShortDay('2026-12-19'), 'Sab, 19 Des 2026');
    assert.equal(formatDateLong('2026-12-19'), 'Sabtu, 19 Desember 2026');
    assert.equal(formatDecimal('87.50', { trimZeros: true }), '87,5');
    assert.equal(formatDecimal('88.50'), '88,50');
    assert.equal(formatDecimal('1234.5'), '1.234,5');
    assert.equal(formatDecimal(null), '—');
    assert.equal(formatApproxPages('1.5'), '≈ 1,5 hlm');
    assert.equal(formatApproxPages(null), '—');
    assert.equal(formatTime('2026-12-18T23:52:00.000Z'), '06.52');
});

test('perhitungan tanggal, pekan, dan kunci ayat', () => {
    assert.equal(addDays('2026-12-19', 1), '2026-12-20');
    assert.equal(addDays('2026-12-19', -2), '2026-12-17');
    assert.deepEqual(weekBounds('2026-12-19', 'monday'), { from: '2026-12-14', to: '2026-12-20' });
    assert.deepEqual(weekBounds('2026-12-19', 'saturday'), { from: '2026-12-19', to: '2026-12-25' });
    assert.deepEqual(weekBounds('2026-12-19', 'sunday'), { from: '2026-12-13', to: '2026-12-19' });
    assert.deepEqual(monthBounds('2026-12-19'), { from: '2026-12-01', to: '2026-12-31' });
    assert.equal(isoWeekdayOf('2026-12-20'), 7);
    assert.deepEqual(parseAyahKey('2:255'), { surah: 2, ayah: 255 });
    assert.equal(parseAyahKey('bukan-ayat'), null);
    assert.ok(compareAyahKeys('2:255', '3:1') < 0);
    assert.ok(compareAyahKeys('78:40', '78:5') > 0);
});

test('pembangkit ULID valid dan unik', () => {
    const a = createUlid(1766130000000);
    const b = createUlid(1766130000000);
    const c = createUlid(1766130000001);
    assert.ok(isValidUlid(a));
    assert.ok(isValidUlid(b));
    assert.ok(isValidUlid(c));
    assert.notEqual(a, b);
    assert.ok(b > a);
    assert.ok(c > b);
});

test('parser pintasan layar Hari ini mematuhi fokus kotak teks', () => {
    assert.deepEqual(parseTodayShortcut({ key: 'ArrowDown' }), { type: 'next_student' });
    assert.deepEqual(parseTodayShortcut({ key: 'ArrowUp' }), { type: 'prev_student' });
    assert.deepEqual(parseTodayShortcut({ key: 'z' }), { type: 'set_kind', kind: 'ziyadah' });
    assert.deepEqual(parseTodayShortcut({ key: 'M' }), { type: 'set_kind', kind: 'murajaah' });
    assert.deepEqual(parseTodayShortcut({ key: 't' }), { type: 'set_kind', kind: 'tasmi' });
    assert.deepEqual(parseTodayShortcut({ key: '2' }), { type: 'set_fluency_index', index: 1 });
    assert.deepEqual(parseTodayShortcut({ key: '+' }), { type: 'increment_mistake' });
    assert.deepEqual(parseTodayShortcut({ key: '-' }), { type: 'decrement_mistake' });
    assert.deepEqual(parseTodayShortcut({ key: '/' }), { type: 'focus_search' });
    assert.deepEqual(parseTodayShortcut({ key: 'Enter' }), { type: 'save' });
    assert.deepEqual(parseTodayShortcut({ key: 'Enter', shiftKey: true }), { type: 'save_and_next' });
    assert.deepEqual(parseTodayShortcut({ key: 'b', ctrlKey: true, targetTagName: 'INPUT' }), { type: 'toggle_sidebar' });

    // Nonaktif saat di kotak teks kecuali Enter dan Ctrl+B
    assert.equal(parseTodayShortcut({ key: 'z', targetTagName: 'INPUT' }), null);
    assert.equal(parseTodayShortcut({ key: 'ArrowDown', targetTagName: 'INPUT' }), null);
    assert.equal(parseTodayShortcut({ key: '/', targetTagName: 'TEXTAREA' }), null);
    assert.deepEqual(parseTodayShortcut({ key: 'Enter', targetTagName: 'INPUT' }), { type: 'save' });
    assert.deepEqual(parseTodayShortcut({ key: 'Enter', shiftKey: true, targetTagName: 'INPUT' }), { type: 'save_and_next' });
    assert.equal(parseTodayShortcut({ key: 'Enter', targetTagName: 'TEXTAREA' }), null);
});

test('reducer status simpan otomatis menjaga transisi konflik', () => {
    let s = initialSaveState;
    assert.equal(formatSaveStatusText(s), 'Belum ada perubahan');
    s = saveStateReducer(s, { type: 'CHANGE' });
    assert.equal(s.phase, 'dirty');
    s = saveStateReducer(s, { type: 'START_SAVE' });
    assert.equal(formatSaveStatusText(s), 'Menyimpan…');
    s = saveStateReducer(s, { type: 'SAVE_SUCCESS', at: '10.42' });
    assert.equal(formatSaveStatusText(s), 'Tersimpan 10.42');
    s = saveStateReducer(s, { type: 'SAVE_ERROR', message: 'Gagal tulis' });
    assert.equal(formatSaveStatusText(s), 'Gagal menyimpan');
    s = saveStateReducer(s, { type: 'SAVE_CONFLICT', message: 'Draf berubah' });
    assert.equal(s.phase, 'conflict');
    // Perubahan lokal tidak menghapus status konflik
    s = saveStateReducer(s, { type: 'CHANGE' });
    assert.equal(s.phase, 'conflict');
    s = saveStateReducer(s, { type: 'RESET_SAVED', at: '10.45' });
    assert.equal(formatSaveStatusText(s), 'Tersimpan 10.45');
});

test('flushDraftBeforeFinalize menyimpan ulang perubahan yang muncul di tengah simpan', async () => {
    let dirty = false;
    let rev = 1;
    let saveCalls = 0;
    let resolveInFlight;
    let inFlight = new Promise((resolve) => {
        resolveInFlight = resolve;
    });

    const finalizePromise = flushDraftBeforeFinalize({
        getInFlight: () => inFlight,
        isDirty: () => dirty,
        hasSaveError: () => false,
        getCurrentRevision: () => rev,
        save: async () => {
            saveCalls += 1;
            dirty = false;
            rev += 1;
            return rev;
        },
    });

    // Guru mengubah isian saat simpan pertama masih berjalan
    dirty = true;
    inFlight = null;
    rev = 2;
    resolveInFlight(2);

    const finalRev = await finalizePromise;
    assert.equal(saveCalls, 1);
    assert.equal(dirty, false);
    assert.equal(finalRev, 3);
});

test('flushDraftBeforeFinalize berhenti dengan null bila simpan ulang gagal', async () => {
    let dirty = true;
    const rev = await flushDraftBeforeFinalize({
        getInFlight: () => null,
        isDirty: () => dirty,
        hasSaveError: () => false,
        getCurrentRevision: () => 4,
        save: async () => {
            dirty = false;
            return null;
        },
    });
    assert.equal(rev, null);
});

test('flushDraftBeforeFinalize meneruskan revisi dan isian terbaru ke simpan kedua tanpa stale closure', async () => {
    const lockVersionRef = { current: 10 };
    const notesRef = { current: 'catatan awal' };
    const dirtyRef = { current: true };
    const payloads = [];

    const save = async () => {
        const expectedRevision = lockVersionRef.current;
        const notes = notesRef.current;
        payloads.push({ expectedRevision, notes });
        dirtyRef.current = false;

        // Simulasikan guru mengubah catatan saat simpan pertama sedang berjalan
        if (payloads.length === 1) {
            notesRef.current = 'catatan revisi';
            dirtyRef.current = true;
            lockVersionRef.current = 11;
            return 11;
        }
        lockVersionRef.current = 12;
        return 12;
    };

    const finalRev = await flushDraftBeforeFinalize({
        getInFlight: () => null,
        isDirty: () => dirtyRef.current,
        hasSaveError: () => false,
        getCurrentRevision: () => lockVersionRef.current,
        save,
    });

    assert.equal(finalRev, 12);
    assert.deepEqual(payloads, [
        { expectedRevision: 10, notes: 'catatan awal' },
        { expectedRevision: 11, notes: 'catatan revisi' },
    ]);
});

test('urutan hari kalender mengikuti awal pekan', () => {
    assert.deepEqual(weekdayOrder('monday'), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(weekdayOrder('saturday'), [6, 7, 1, 2, 3, 4, 5]);
    assert.deepEqual(weekdayOrder('sunday'), [7, 1, 2, 3, 4, 5, 6]);
});

test('setiap tabel cadangan punya nama yang dimengerti guru', () => {
    const rust = readFileSync(new URL('../../core/src/backup/data.rs', import.meta.url), 'utf8');
    const block = rust.split('TABLES: &[&str] = &[')[1].split('];')[0];
    const tables = [...block.matchAll(/"(\w+)"/g)].map((m) => m[1]);
    assert.ok(tables.length > 20);
    assert.deepEqual(tables.filter((t) => !BACKUP_TABLE_LABELS[t]), []);
});

test('naskah lisensi tampil tanpa tanda komentar dan tetap utuh', () => {
    const raw = readFileSync(new URL('../../src-tauri/resources/quran/LICENSE-TANZIL.txt', import.meta.url), 'utf8');
    const text = readableNotice(raw);
    assert.ok(!/^#/m.test(text));
    assert.ok(text.includes('Copyright (C) 2007-2026 Tanzil Project'));
    assert.ok(text.includes('CHANGING IT IS NOT ALLOWED'));
});

test('tanggal dan jam mengikuti zona waktu pengaturan, bukan zona perangkat', () => {
    const before = process.env.TZ;
    const ts = '2026-12-18T18:30:00.000Z';
    try {
        for (const device of ['Asia/Jakarta', 'UTC', 'America/New_York', 'Pacific/Kiritimati']) {
            process.env.TZ = device;
            setTimeZone('Asia/Jakarta');
            assert.equal(localDatePart(ts), '2026-12-19', device);
            assert.equal(formatDateLong(ts), 'Sabtu, 19 Desember 2026', device);
            assert.equal(formatDateShortDay(ts), 'Sab, 19 Des 2026', device);
            assert.equal(formatDayMonth(ts, '2026-12-19'), 'Hari ini', device);
            assert.equal(formatDateTime(ts), '19 Des 2026, 01.30', device);
            assert.equal(localTodayISO(new Date(ts)), '2026-12-19', device);
            assert.equal(formatDate('2026-12-19'), '19 Des 2026', device);
            assert.equal(addDays('2026-12-31', 1), '2027-01-01', device);
            setTimeZone('America/New_York');
            assert.equal(formatDateTime(ts), '18 Des 2026, 13.30', device);
        }
        setTimeZone('Asia/Jakarta');
        setTimeZone('Zona/Salah');
        assert.equal(formatDate(ts), '19 Des 2026');
        assert.equal(formatDate('rusakT'), '—');
        assert.equal(formatTime('rusakT'), '—');
    } finally {
        setTimeZone('Asia/Jakarta');
        if (before === undefined) delete process.env.TZ;
        else process.env.TZ = before;
    }
});

test('rentang panjang dipecah tanpa ayat terlewat atau ganda', () => {
    const surahs = [{ number: 1, ayahCount: 7 }, { number: 2, ayahCount: 286 }, { number: 3, ayahCount: 200 }];
    assert.deepEqual(splitAyahRange({ start: '1:1', end: '3:7' }, surahs, 300), [{ start: '1:1', end: '3:7' }]);
    assert.deepEqual(splitAyahRange({ start: '1:1', end: '3:8' }, surahs, 300), [
        { start: '1:1', end: '3:7' },
        { start: '3:8', end: '3:8' },
    ]);
    assert.deepEqual(splitAyahRange({ start: '1:6', end: '2:3' }, surahs, 2), [
        { start: '1:6', end: '1:7' },
        { start: '2:1', end: '2:2' },
        { start: '2:3', end: '2:3' },
    ]);
});

test('seluruh halaman diambil sampai cursor habis', async () => {
    const seen = [];
    const items = await collectPages(async (cursor) => {
        seen.push(cursor);
        return cursor ? { items: [3], nextCursor: null } : { items: [1, 2], nextCursor: 'b' };
    });
    assert.deepEqual(items, [1, 2, 3]);
    assert.deepEqual(seen, [undefined, 'b']);
});
