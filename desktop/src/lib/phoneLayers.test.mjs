import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeTopLayer, pushLayer } from './backStack.ts';
import { fileLabel, isReopenable } from './filePath.ts';

test('tombol kembali menutup lembar teratas saja', () => {
    const closed = [];
    assert.equal(closeTopLayer(), false);
    const removeFirst = pushLayer(() => closed.push('bawah'));
    const removeSecond = pushLayer(() => closed.push('atas'));
    assert.equal(closeTopLayer(), true);
    assert.deepEqual(closed, ['atas']);
    removeSecond();
    removeSecond();
    closeTopLayer();
    assert.deepEqual(closed, ['atas', 'bawah']);
    removeFirst();
    assert.equal(closeTopLayer(), false);
});

test('alamat dokumen Android ditampilkan sebagai nama berkas', () => {
    assert.equal(fileLabel('/home/guru/a.mtbackup'), '/home/guru/a.mtbackup');
    assert.equal(fileLabel('/data/user/0/id.tahfidz.mutabaah/berkas-pulih/a.mtbackup'), 'a.mtbackup');
    assert.equal(fileLabel('content://x/document/primary%3ADownload%2Fa.mtbackup'), 'a.mtbackup');
    assert.equal(fileLabel('content://x/document/msf%3A12'), 'Berkas pilihan Anda');
    assert.equal(fileLabel('content://x/%E0%A4%A'), 'Berkas pilihan Anda');
});

test('hanya jalur lengkap yang bisa dibuka lagi dari riwayat', () => {
    for (const path of ['/home/guru/a.mtbackup', 'D:\\Cadangan\\a.mtbackup', '\\\\server\\a.mtbackup']) assert.ok(isReopenable(path));
    assert.equal(isReopenable('mutabaah-2026-12-21.mtbackup'), false);
});
