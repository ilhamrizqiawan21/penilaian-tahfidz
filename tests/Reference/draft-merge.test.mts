import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeDraft, type DraftContent } from '../../resources/js/Assessment/mergeDraft.ts';

const base: DraftContent = {
    direct: { lancar: '80' },
    overrides: {},
    ranges: [{ startSurah: 1, startAyah: 1, endSurah: 1, endAyah: 7 }],
    events: [{ id: 'lama', kind: 'penalty', ayah_id: 'a1', rule_id: 'r1', active: true }],
    lastAyahId: 'a1',
    notes: '',
};

test('anotasi tab lain tetap ada ketika tab ini hanya mengubah catatan', () => {
    const added = { id: 'tajwid', kind: 'penalty' as const, ayah_id: 'a2', rule_id: 'r1', active: true };
    const server = { ...base, events: [...base.events, added] };
    const result = mergeDraft(base, { ...base, notes: 'Ulangi ayat 3' }, server);
    assert.deepEqual(result.conflicts, []);
    assert.deepEqual(result.merged.events.map((e) => e.id), ['lama', 'tajwid']);
    assert.equal(result.merged.notes, 'Ulangi ayat 3');
});

test('anotasi baru dari kedua tab digabung dan pembatalan tidak diaktifkan ulang', () => {
    const mine = { id: 'saya', kind: 'note' as const, ayah_id: 'a3', note: 'Baik', active: true };
    const server = { ...base, events: [{ ...base.events[0], active: false }] };
    const result = mergeDraft(base, { ...base, events: [...base.events, mine] }, server);
    assert.deepEqual(result.merged.events.map((e) => [e.id, e.active]), [['lama', false], ['saya', true]]);
    const undone = mergeDraft(base, { ...base, events: [{ ...base.events[0], active: false }] }, base);
    assert.equal(undone.merged.events[0].active, false);
});

test('perubahan server dipakai bila isian lokal tidak berubah', () => {
    const server = { ...base, direct: { lancar: '90', tajwid: '70' }, notes: 'Dari tab A', lastAyahId: 'a9' };
    const result = mergeDraft(base, base, server);
    assert.deepEqual(result.conflicts, []);
    assert.deepEqual(result.merged, server);
});

test('isian yang diubah berbeda di dua tempat dilaporkan, bukan ditimpa diam-diam', () => {
    const local = { ...base, direct: { lancar: '85' }, notes: 'Lokal' };
    const server = { ...base, direct: { lancar: '90' }, notes: 'Server' };
    const result = mergeDraft(base, local, server);
    assert.deepEqual(result.conflicts, [
        { field: 'direct', criterionId: 'lancar', local: '85', server: '90' },
        { field: 'notes', local: 'Lokal', server: 'Server' },
    ]);
    assert.equal(result.merged.direct.lancar, '85');
    assert.equal(mergeDraft(base, local, server, 'server').merged.direct.lancar, '90');
    assert.equal(mergeDraft(base, local, server, 'server').merged.notes, 'Server');
});

test('beda penulisan angka atau spasi bukan konflik dan penghapusan isian dihormati', () => {
    const server = { ...base, direct: { lancar: '80.00' } };
    assert.deepEqual(mergeDraft(base, { ...base, direct: { lancar: '85' } }, server).conflicts, []);
    const cleared = mergeDraft(base, { ...base, direct: {} }, base);
    assert.deepEqual(cleared.merged.direct, {});
    assert.deepEqual(mergeDraft({ ...base, notes: 'x ' }, { ...base, notes: 'y' }, { ...base, notes: 'x' }).conflicts, []);
});
