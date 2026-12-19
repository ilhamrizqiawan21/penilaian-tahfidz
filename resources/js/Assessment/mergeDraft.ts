export type Range = { startSurah: number; startAyah: number; endSurah: number; endAyah: number };
export type DraftEvent = { id: string; kind: 'note' | 'penalty'; ayah_id: string; edition_word_id?: string | null; rule_id?: string | null; note?: string | null; active: boolean };
export type Override = { raw: string; reason: string };
export type DraftContent = {
    direct: Record<string, string>;
    overrides: Record<string, Override>;
    ranges: Range[];
    events: DraftEvent[];
    lastAyahId: string | null;
    notes: string;
};
export type DraftConflict =
    | { field: 'direct'; criterionId: string; local: string | undefined; server: string | undefined }
    | { field: 'overrides'; criterionId: string; local: Override | undefined; server: Override | undefined }
    | { field: 'ranges'; local: Range[]; server: Range[] }
    | { field: 'notes'; local: string; server: string };
export type Side = 'local' | 'server';

type Picked<T> = { value: T; conflict: boolean };

function sameText(a: string | undefined, b: string | undefined): boolean {
    const left = a?.trim() ?? '';
    const right = b?.trim() ?? '';
    if (left === right) return true;
    return left !== '' && right !== '' && Number(left) === Number(right);
}

function sameOverride(a: Override | undefined, b: Override | undefined): boolean {
    return sameText(a?.raw, b?.raw) && (a?.reason.trim() ?? '') === (b?.reason.trim() ?? '');
}

function sameRanges(a: Range[], b: Range[]): boolean {
    return a.length === b.length && a.every((range, i) =>
        range.startSurah === b[i].startSurah && range.startAyah === b[i].startAyah
        && range.endSurah === b[i].endSurah && range.endAyah === b[i].endAyah);
}

function pick<T>(base: T, local: T, server: T, same: (a: T, b: T) => boolean, prefer: Side): Picked<T> {
    if (same(local, server) || same(local, base)) return { value: server, conflict: false };
    if (same(server, base)) return { value: local, conflict: false };
    return { value: prefer === 'local' ? local : server, conflict: true };
}

function mergeRecord<T>(
    base: Record<string, T>,
    local: Record<string, T>,
    server: Record<string, T>,
    same: (a: T | undefined, b: T | undefined) => boolean,
    prefer: Side,
): { merged: Record<string, T>; conflictKeys: string[] } {
    const keys = [...new Set([...Object.keys(server), ...Object.keys(local)])];
    const picked = keys.map((key) => ({ key, ...pick<T | undefined>(base[key], local[key], server[key], same, prefer) }));
    return {
        merged: Object.fromEntries(picked.filter((item) => item.value !== undefined).map((item) => [item.key, item.value as T])),
        conflictKeys: picked.filter((item) => item.conflict).map((item) => item.key),
    };
}

/** Gabungkan anotasi kedua sisi; pembatalan bersifat permanen sehingga selalu menang. */
function mergeEvents(local: DraftEvent[], server: DraftEvent[]): DraftEvent[] {
    const localById = new Map(local.map((event) => [event.id, event]));
    const serverIds = new Set(server.map((event) => event.id));
    return [
        ...server.map((event) => ({ ...event, active: event.active && (localById.get(event.id)?.active ?? true) })),
        ...local.filter((event) => !serverIds.has(event.id)),
    ];
}

/**
 * Gabungan tiga arah: `base` adalah isi server terakhir yang dikenal tab ini.
 * Isian yang diubah berbeda di kedua sisi masuk `conflicts`; `prefer` menentukan nilai yang dipakai.
 */
export function mergeDraft(
    base: DraftContent,
    local: DraftContent,
    server: DraftContent,
    prefer: Side = 'local',
): { merged: DraftContent; conflicts: DraftConflict[] } {
    const direct = mergeRecord(base.direct, local.direct, server.direct, sameText, prefer);
    const overrides = mergeRecord(base.overrides, local.overrides, server.overrides, sameOverride, prefer);
    const ranges = pick(base.ranges, local.ranges, server.ranges, sameRanges, prefer);
    const notes = pick(base.notes, local.notes, server.notes, (a, b) => a.trim() === b.trim(), prefer);
    const conflicts: DraftConflict[] = [
        ...direct.conflictKeys.map((criterionId) => ({ field: 'direct' as const, criterionId, local: local.direct[criterionId], server: server.direct[criterionId] })),
        ...overrides.conflictKeys.map((criterionId) => ({ field: 'overrides' as const, criterionId, local: local.overrides[criterionId], server: server.overrides[criterionId] })),
        ...(ranges.conflict ? [{ field: 'ranges' as const, local: local.ranges, server: server.ranges }] : []),
        ...(notes.conflict ? [{ field: 'notes' as const, local: local.notes, server: server.notes }] : []),
    ];
    return {
        merged: {
            direct: direct.merged,
            overrides: overrides.merged,
            ranges: ranges.value,
            events: mergeEvents(local.events, server.events),
            // Penanda posisi baca, bukan nilai: posisi tab ini dipakai bila memang berpindah
            lastAyahId: local.lastAyahId === base.lastAyahId ? server.lastAyahId : local.lastAyahId,
            notes: notes.value,
        },
        conflicts,
    };
}
