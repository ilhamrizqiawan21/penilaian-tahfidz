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
        const params = source.split(`fn ${command}(`)[1].split(')')[0];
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
