import type { Page } from '../api/types';

/** Ambil semua halaman sampai `nextCursor` habis. */
export async function collectPages<T>(load: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | undefined;
    do {
        const page = await load(cursor);
        items.push(...page.items);
        cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return items;
}
