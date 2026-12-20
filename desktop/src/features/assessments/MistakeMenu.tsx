import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import type { Criterion } from '../../api/types';
import { formatDecimal } from '../../lib/format';
import { t } from '../../i18n';

const GAP = 6;
const EDGE = 8;

/** Menu jenis kesalahan yang muncul di dekat kata atau nomor ayat yang diklik. */
export function MistakeMenu({
    anchor,
    title,
    titleIsArabic,
    criteria,
    markedRuleIds,
    onPick,
    onClose,
}: {
    anchor: HTMLElement;
    title: string;
    titleIsArabic: boolean;
    criteria: Criterion[];
    markedRuleIds: ReadonlySet<string>;
    onPick: (ruleId: string) => void;
    onClose: () => void;
}) {
    const menuRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const groups = criteria.filter((c) => c.rules.length > 0);
    const numberById = new Map(groups.flatMap((c) => c.rules).map((r, i) => [r.id, i + 1]));

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    // Letakkan di bawah kata; pindah ke atas bila ruang di bawah tidak cukup
    useLayoutEffect(() => {
        const menu = menuRef.current;
        if (!menu) return;
        const a = anchor.getBoundingClientRect();
        const spaceBelow = window.innerHeight - a.bottom - GAP - EDGE;
        const spaceAbove = a.top - GAP - EDGE;
        const below = menu.offsetHeight <= spaceBelow || spaceBelow >= spaceAbove;
        menu.style.maxHeight = `${below ? spaceBelow : spaceAbove}px`;
        const top = below ? a.bottom + GAP : a.top - GAP - menu.offsetHeight;
        const left = Math.min(Math.max(EDGE, a.right - menu.offsetWidth), window.innerWidth - menu.offsetWidth - EDGE);
        menu.style.top = `${top}px`;
        menu.style.left = `${left}px`;
        menu.querySelector<HTMLElement>('[role=menuitemcheckbox]')?.focus({ preventScroll: true });
        return () => {
            // Jangan rebut fokus bila guru sudah mengklik tempat lain
            if (menu.contains(document.activeElement) || document.activeElement === document.body) {
                anchor.focus({ preventScroll: true });
            }
        };
    }, [anchor]);

    useEffect(() => {
        const isInside = (target: EventTarget | null) => target instanceof Node && Boolean(menuRef.current?.contains(target));
        const onPointerDown = (e: PointerEvent) => {
            // Klik pada kata yang sama ditangani tombol kata itu sendiri
            if (!isInside(e.target) && !(e.target instanceof Node && anchor.contains(e.target))) onCloseRef.current();
        };
        const onScroll = (e: Event) => {
            if (!isInside(e.target)) onCloseRef.current();
        };
        const onResize = () => onCloseRef.current();
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onResize);
        };
    }, [anchor]);

    const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape' || e.key === 'Tab') {
            e.preventDefault();
            onClose();
            return;
        }
        const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=menuitemcheckbox]')];
        const index = items.findIndex((el) => el === document.activeElement);
        const focusAt = (i: number) => {
            e.preventDefault();
            items[(i + items.length) % items.length]?.focus();
        };
        if (e.key === 'ArrowDown') focusAt(index + 1);
        else if (e.key === 'ArrowUp') focusAt(index <= 0 ? items.length - 1 : index - 1);
        else if (e.key === 'Home') focusAt(0);
        else if (e.key === 'End') focusAt(items.length - 1);
        else if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const picked = [...numberById].find(([, n]) => n === Number(e.key));
            if (picked) {
                e.preventDefault();
                onPick(picked[0]);
            }
        }
    };

    return createPortal(
        <div ref={menuRef} className="mistake-menu" role="menu" aria-label={t('Jenis kesalahan untuk {0}', title)} onKeyDown={onKeyDown}>
            <div className="mistake-menu-title">
                <span>{t('Apa kesalahannya?')}</span>
                <span className={titleIsArabic ? 'mistake-word' : undefined} lang={titleIsArabic ? 'ar' : undefined}>
                    {title}
                </span>
            </div>
            {groups.map((c) => (
                <div key={c.id} role="group" aria-label={c.name}>
                    <div className="mistake-menu-group">{c.name}</div>
                    {c.rules.map((r) => {
                        const marked = markedRuleIds.has(r.id);
                        const number = numberById.get(r.id) ?? 0;
                        return (
                            <button
                                key={r.id}
                                type="button"
                                role="menuitemcheckbox"
                                aria-checked={marked}
                                tabIndex={-1}
                                className={marked ? 'mistake-menu-item is-marked' : 'mistake-menu-item'}
                                onClick={() => onPick(r.id)}
                            >
                                <span className="mistake-menu-key" aria-hidden="true">
                                    {marked ? <Check size={14} strokeWidth={2} /> : number <= 9 ? number : ''}
                                </span>
                                <span className="mistake-menu-name">{r.name}</span>
                                <span className="mistake-menu-points">
                                    {marked ? t('Hapus') : `−${formatDecimal(r.deductionPoints, { trimZeros: true })}`}
                                </span>
                            </button>
                        );
                    })}
                </div>
            ))}
        </div>,
        document.body,
    );
}
