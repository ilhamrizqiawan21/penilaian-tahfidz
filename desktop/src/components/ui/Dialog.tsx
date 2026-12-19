import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Dialog({
    open,
    onClose,
    title,
    maxWidth = 460,
    actions,
    children,
    closeDisabled = false,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    maxWidth?: number;
    actions?: ReactNode;
    children: ReactNode;
    closeDisabled?: boolean;
}) {
    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
            'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)',
        );
        firstFocusable?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !closeDisabled) {
                event.preventDefault();
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            previous?.focus();
        };
    }, [open, onClose, closeDisabled]);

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
                <h2 id={titleId} className="dialog-title">{title}</h2>
                {children}
                {actions && <div className="dialog-actions">{actions}</div>}
            </div>
        </div>
    );
}
