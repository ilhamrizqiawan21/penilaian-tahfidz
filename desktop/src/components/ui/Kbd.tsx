import type { ReactNode } from 'react';

export function Kbd({ children, onSolid = false }: { children: ReactNode; onSolid?: boolean }) {
    return <kbd className={onSolid ? 'kbd kbd-on-solid' : 'kbd'}>{children}</kbd>;
}

export function BrandMark() {
    const heights = [14, 14, 14, 7, 2];
    return (
        <span className="brand-mark" aria-hidden="true">
            {heights.map((h, i) => (
                <span key={i} className="brand-mark-bar" style={{ height: `${h}px` }} />
            ))}
        </span>
    );
}
