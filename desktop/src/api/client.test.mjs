import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { test, afterEach } from 'node:test';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import * as api from './client.ts';

globalThis.window = {};
afterEach(clearMocks);

test('setiap command terdaftar memakai nama dan argumen IPC yang sesuai', async () => {
    const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
    const commands = [...rust.matchAll(/commands::(\w+)::(\w+),/g)];
    assert.ok(commands.length > 0);
    mockIPC((command, args) => ({ command, args }));
    for (const [, module, command] of commands) {
        const source = readFileSync(new URL(`../../src-tauri/src/commands/${module}.rs`, import.meta.url), 'utf8');
        // Command async boleh generik atas runtime, mis. `fn backup_create<R: Runtime>(`
        const params = source.split(new RegExp(`fn ${command}(?:<[^>]*>)?\\(`))[1].split(')')[0];
        const input = { id: 'uji' };
        assert.equal(typeof api[command], 'function', command);
        const actual = await api[command](input);
        assert.equal(actual.command, command);
        assert.deepEqual(actual.args ?? {}, params.includes('input:') ? { input } : {}, command);
    }
});

test('klien menjaga detail validasi dan konflik serta menyembunyikan error mentah', async () => {
    for (const body of [
        { code: 'validation', message: 'Periksa isian.', fields: { name: 'Wajib' } },
        { code: 'conflict', message: 'Muat ulang.', current: { lockVersion: 3 } },
        'detail internal',
    ]) {
        mockIPC(() => Promise.reject(body));
        await assert.rejects(api.getAppInfo(), (error) => {
            assert.ok(error instanceof api.ApiError);
            assert.equal(error.command, 'app_info');
            assert.equal(error.code, body.code ?? 'internal');
            assert.equal(error.message, body.message ?? 'Terjadi kesalahan yang tidak diketahui.');
            assert.deepEqual(error.fields, body.fields);
            assert.deepEqual(error.current, body.current);
            return true;
        });
    }
});

test('dialog berkas memberi ekstensi, menghormati batal, dan membungkus kegagalan', async () => {
    const calls = [];
    let answer = '/home/guru/cadangan';
    mockIPC((command, args) => {
        if (command === 'plugin:path|resolve_directory') return '/home/guru/Dokumen';
        if (command === 'plugin:path|join') return args.paths.join('/');
        calls.push({ command, args });
        return answer;
    });
    assert.equal(await api.pick_save_path('backup', 'cadangan.mtbackup'), '/home/guru/cadangan.mtbackup');
    assert.equal(calls[0].command, 'plugin:dialog|save');
    assert.deepEqual(calls[0].args.options.filters[0].extensions, ['mtbackup']);
    assert.equal(calls[0].args.options.defaultPath, '/home/guru/Dokumen/cadangan.mtbackup');
    answer = '/home/guru/rekap.CSV';
    assert.equal(await api.pick_save_path('csv', 'rekap.csv'), '/home/guru/rekap.CSV');
    answer = '/home/guru/lama.mtbackup';
    assert.equal(await api.pick_open_path('backup'), '/home/guru/lama.mtbackup');
    assert.equal(calls[2].command, 'plugin:dialog|open');
    // Android: alamat dokumen tidak boleh ditempeli ekstensi
    answer = 'content://com.android.providers.downloads.documents/document/msf%3A12';
    assert.equal(await api.pick_save_path('backup', 'cadangan.mtbackup'), answer);
    answer = null;
    assert.equal(await api.pick_save_path('csv', 'rekap.csv'), null);
    assert.equal(await api.pick_open_path('backup'), null);
    mockIPC((command, args) => {
        if (command === 'plugin:path|resolve_directory') return args.directory === 6 ? Promise.reject('unknown path') : '/home/guru';
        if (command === 'plugin:path|join') return args.paths.join('/');
        return args.options.defaultPath;
    });
    assert.equal(await api.pick_save_path('csv', 'rekap.csv'), '/home/guru/rekap.csv');
    mockIPC(() => Promise.reject('izin ditolak'));
    await assert.rejects(api.pick_open_path('backup'), (error) => error instanceof api.ApiError && error.code === 'io');
});
