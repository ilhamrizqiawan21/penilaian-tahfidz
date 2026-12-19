/* Pembangkit ULID (Crockford Base32, 26 karakter) untuk clientRequestId dan clientEventId */

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

let lastTime = 0;
let lastRandom: number[] = new Array(16).fill(0);

function randomByte(): number {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
        const buf = new Uint8Array(1);
        globalThis.crypto.getRandomValues(buf);
        return buf[0];
    }
    return Math.floor(Math.random() * 256);
}

function encodeTime(timeMs: number): string {
    let t = Math.max(0, Math.floor(timeMs));
    let out = '';
    for (let i = 0; i < 10; i++) {
        out = CROCKFORD[t % 32] + out;
        t = Math.floor(t / 32);
    }
    return out;
}

export function createUlid(nowMs: number = Date.now()): string {
    const timePart = encodeTime(nowMs);
    if (nowMs === lastTime) {
        // Monotonic increment untuk panggilan dalam milidetik yang sama
        for (let i = 15; i >= 0; i--) {
            if (lastRandom[i] < 31) {
                lastRandom[i] += 1;
                break;
            }
            lastRandom[i] = 0;
        }
    } else {
        lastTime = nowMs;
        lastRandom = Array.from({ length: 16 }, () => randomByte() & 31);
    }
    const randPart = lastRandom.map((v) => CROCKFORD[v]).join('');
    return timePart + randPart;
}

export function isValidUlid(value: string): boolean {
    return /^[0-9A-HJKMNP-TV-Z]{26}$/.test(value);
}
