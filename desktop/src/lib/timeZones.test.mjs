import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMON_TIME_ZONES, deviceTimeZone, otherTimeZones } from './timeZones.ts';
import { formatTime, localTodayISO, setTimeZone } from './format.ts';

test('zona waktu perangkat dipakai, dan Jakarta bila tidak diketahui', () => {
    assert.equal(deviceTimeZone(() => 'Asia/Kuala_Lumpur'), 'Asia/Kuala_Lumpur');
    assert.equal(deviceTimeZone(() => undefined), 'Asia/Jakarta');
    assert.equal(deviceTimeZone(() => { throw new Error('tidak didukung'); }), 'Asia/Jakarta');
});

test('zona terpilih selalu ada di daftar dan tidak ganda', () => {
    const common = COMMON_TIME_ZONES.map((z) => z.value);
    const others = otherTimeZones('Mars/Base');
    assert.ok(others.includes('Mars/Base') && others.includes('Europe/London'));
    assert.deepEqual(others.filter((z) => common.includes(z)), []);
    assert.equal(new Set(others).size, others.length);
    assert.ok(!otherTimeZones('Asia/Kuala_Lumpur').includes('Asia/Kuala_Lumpur'));
});

test('jam dan tanggal Malaysia benar sesaat setelah tengah malam', () => {
    const instant = new Date('2026-12-19T16:30:00.000Z');
    try {
        setTimeZone('Asia/Kuala_Lumpur');
        assert.equal(localTodayISO(instant), '2026-12-20');
        assert.equal(formatTime(instant), '00.30');
        setTimeZone('Asia/Jakarta');
        assert.equal(localTodayISO(instant), '2026-12-19');
    } finally {
        setTimeZone('Asia/Jakarta');
    }
});
