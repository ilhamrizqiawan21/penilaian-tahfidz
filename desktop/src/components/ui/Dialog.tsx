import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';
import { pushLayer } from '../../lib/backStack';
import { t } from '../../i18n';

export function Dialog({
    open,
    onClose,
    title,
    maxWidth = 460,
    actions,
    children,
    closeDisabled = false,
    closable = false,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    maxWidth?: number;
    actions?: ReactNode;
    children: ReactNode;
    closeDisabled?: boolean;
    /** Tampilkan tombol tutup di samping judul (lembar bawah ponsel). */
    closable?: boolean;
}) {
    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);

    // onClose sering berupa fungsi inline yang berganti tiap render. Simpan di ref agar efek fokus
    // hanya berjalan saat dialog dibuka; bila tidak, setiap ketikan memindahkan fokus ke kolom pertama.
    const onCloseRef = useRef(onClose);
    const closeDisabledRef = useRef(closeDisabled);
    useEffect(() => {
        onCloseRef.current = onClose;
        closeDisabledRef.current = closeDisabled;
    });

    useEffect(() => {
        if (!open) return;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
            'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)',
        );
        firstFocusable?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !closeDisabledRef.current) {
                event.preventDefault();
                onCloseRef.current();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        const removeLayer = pushLayer(() => {
            if (!closeDisabledRef.current) onCloseRef.current();
        });
        return () => {
            removeLayer();
            document.removeEventListener('keydown', onKeyDown);
            previous?.focus();
        };
    }, [open]);

    if (!open) return null;

    return (
        <div
            className="dialog-backdrop"
            role="presentation"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget && !closeDisabled) onClose();
            }}
        >
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="dialog-panel"
                style={{ maxWidth }}
            >
                <div className="dialog-head">
                    <h2 id={titleId} className="dialog-title">{title}</h2>
                    {closable && (
                        <IconButton label={t('Tutup')} disabled={closeDisabled} onClick={onClose}>
                            <X size={20} strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                    )}
                </div>
                {children}
                {actions && <div className="dialog-actions">{actions}</div>}
            </div>
        </div>
    );
}
