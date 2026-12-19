/* Parser pintasan keyboard untuk layar Hari ini */

export type TodayShortcutAction =
    | { type: 'prev_student' }
    | { type: 'next_student' }
    | { type: 'set_kind'; kind: 'ziyadah' | 'murajaah' | 'tasmi' }
    | { type: 'set_fluency_index'; index: number }
    | { type: 'increment_mistake' }
    | { type: 'decrement_mistake' }
    | { type: 'save' }
    | { type: 'save_and_next' }
    | { type: 'focus_search' }
    | { type: 'toggle_sidebar' };

export type KeyEventLike = {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
    targetTagName?: string;
    targetIsContentEditable?: boolean;
    targetRole?: string | null;
};

export function isTextInputTarget(event: KeyEventLike): boolean {
    if (event.targetIsContentEditable) return true;
    const tag = (event.targetTagName ?? '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function parseTodayShortcut(event: KeyEventLike): TodayShortcutAction | null {
    const key = event.key;
    const ctrlOrMeta = Boolean(event.ctrlKey || event.metaKey);

    // Ctrl+B bekerja di mana saja
    if (ctrlOrMeta && !event.altKey && key.toLowerCase() === 'b') {
        return { type: 'toggle_sidebar' };
    }

    // Enter dan Shift+Enter tetap aktif saat fokus di kotak isian teks (kecuali textarea)
    const tag = (event.targetTagName ?? '').toUpperCase();
    if (key === 'Enter' && !ctrlOrMeta && !event.altKey) {
        if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return null;
        return event.shiftKey ? { type: 'save_and_next' } : { type: 'save' };
    }

    // Pintasan lain tidak aktif saat fokus di kotak isian teks
    if (isTextInputTarget(event) || ctrlOrMeta || event.altKey) {
        return null;
    }

    switch (key) {
        case 'ArrowUp':
            return { type: 'prev_student' };
        case 'ArrowDown':
            return { type: 'next_student' };
        case 'z':
        case 'Z':
            return { type: 'set_kind', kind: 'ziyadah' };
        case 'm':
        case 'M':
            return { type: 'set_kind', kind: 'murajaah' };
        case 't':
        case 'T':
            return { type: 'set_kind', kind: 'tasmi' };
        case '1':
            return { type: 'set_fluency_index', index: 0 };
        case '2':
            return { type: 'set_fluency_index', index: 1 };
        case '3':
            return { type: 'set_fluency_index', index: 2 };
        case '+':
        case '=':
            return { type: 'increment_mistake' };
        case '-':
        case '_':
            return { type: 'decrement_mistake' };
        case '/':
            return { type: 'focus_search' };
        default:
            return null;
    }
}
