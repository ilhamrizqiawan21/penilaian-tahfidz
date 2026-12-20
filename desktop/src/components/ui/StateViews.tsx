import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, CircleAlert, CloudCheck, LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from './Button';
import type { SaveStatus } from '../../lib/saveState';
import { formatSaveStatusText } from '../../lib/saveState';
import { t } from '../../i18n';

export function PageHeader({
    title,
    subtitle,
    backTo,
    backLabel,
    actions,
}: {
    title: string;
    subtitle?: ReactNode;
    backTo?: string;
    backLabel?: string;
    actions?: ReactNode;
}) {
    return (
        <header className="page-header">
            <div className="page-header-text">
                {backTo && backLabel && (
                    <Link to={backTo} className="page-header-back">
                        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                        <span>{backLabel}</span>
                    </Link>
                )}
                <h1 className="page-title">{title}</h1>
                {subtitle && <p className="page-subtitle tnum">{subtitle}</p>}
            </div>
            {actions && <div className="page-header-actions">{actions}</div>}
        </header>
    );
}

export function Card({
    title,
    right,
    flush = false,
    compact = false,
    className = '',
    children,
}: {
    title?: ReactNode;
    right?: ReactNode;
    flush?: boolean;
    compact?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section className={['card', flush ? 'card-flush' : '', compact ? 'card-compact' : '', className].filter(Boolean).join(' ')}>
            {title && (
                <div className="card-header">
                    <h2 className="card-title">{title}</h2>
                    {right}
                </div>
            )}
            {children}
        </section>
    );
}

export function SkeletonRows({ count = 6, label = t('Memuat data…') }: { count?: number; label?: string }) {
    return (
        <div className="skeleton-list" role="status" aria-label={label}>
            <span className="sr-only">{label}</span>
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className="skeleton-row">
                    <span className="skeleton-bar" style={{ width: 24 }} />
                    <span className="skeleton-bar" style={{ width: '40%' }} />
                    <span className="skeleton-bar" style={{ width: '24%' }} />
                    <span className="skeleton-bar" style={{ width: '16%', marginLeft: 'auto' }} />
                </div>
            ))}
        </div>
    );
}

export function EmptyState({
    icon,
    title,
    description,
    action,
}: {
    icon?: ReactNode;
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="empty-state">
            {icon && <span style={{ color: 'var(--muted-foreground)' }} aria-hidden="true">{icon}</span>}
            <p className="empty-state-title">{title}</p>
            <p className="empty-state-desc">{description}</p>
            {action}
        </div>
    );
}

export function ErrorState({
    title,
    message,
    detail,
    onRetry,
}: {
    title: string;
    message: string;
    detail?: string;
    onRetry?: () => void;
}) {
    return (
        <div className="error-state" role="alert">
            <p className="error-state-title">
                <CircleAlert size={16} strokeWidth={1.75} style={{ color: 'var(--destructive)' }} aria-hidden="true" />
                <span>{title}</span>
            </p>
            <p className="error-state-desc">{message}</p>
            {detail && <p className="error-state-desc">{detail}</p>}
            {onRetry && (
                <Button variant="secondary" size="sm" icon={<RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />} onClick={onRetry}>
                    {t('Coba lagi')}
                </Button>
            )}
        </div>
    );
}

export function InfoBanner({
    tone = 'neutral',
    icon,
    children,
}: {
    tone?: 'neutral' | 'warning' | 'error';
    icon?: ReactNode;
    children: ReactNode;
}) {
    const iconNode = icon ?? (tone === 'warning'
        ? <TriangleAlert size={16} strokeWidth={1.75} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        : <CircleAlert size={16} strokeWidth={1.75} style={{ color: tone === 'error' ? 'var(--destructive)' : 'var(--muted-foreground)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />);
    return (
        <div
            className={['info-banner', tone === 'warning' ? 'is-warning' : '', tone === 'error' ? 'is-error' : ''].filter(Boolean).join(' ')}
            role={tone === 'error' ? 'alert' : 'status'}
        >
            {iconNode}
            <div style={{ minWidth: 0, flex: 1 }}>{children}</div>
        </div>
    );
}

export function SaveIndicator({
    status,
    onRetry,
    onCompare,
}: {
    status: SaveStatus;
    onRetry?: () => void;
    onCompare?: () => void;
}) {
    const text = formatSaveStatusText(status);
    if (status.phase === 'saving') {
        return (
            <span className="save-indicator" role="status" aria-live="polite">
                <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                <span>{text}</span>
            </span>
        );
    }
    if (status.phase === 'saved') {
        return (
            <span className="save-indicator tnum" role="status" aria-live="polite">
                <CloudCheck size={16} strokeWidth={1.75} style={{ color: 'var(--success)' }} aria-hidden="true" />
                <span>{text}</span>
            </span>
        );
    }
    if (status.phase === 'error') {
        return (
            <span className="save-indicator is-error" role="alert">
                <TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{text}</span>
                {onRetry && (
                    <>
                        <span aria-hidden="true">·</span>
                        <button type="button" className="btn-link" style={{ color: 'var(--foreground)' }} onClick={onRetry}>
                            {t('Coba lagi')}
                        </button>
                    </>
                )}
            </span>
        );
    }
    if (status.phase === 'conflict') {
        return (
            <span className="save-indicator is-conflict" role="alert">
                <TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{text}</span>
                {onCompare && (
                    <>
                        <span aria-hidden="true">·</span>
                        <button type="button" className="btn-link" onClick={onCompare}>
                            {t('Bandingkan')}
                        </button>
                    </>
                )}
            </span>
        );
    }
    if (status.phase === 'dirty') {
        return (
            <span className="save-indicator" role="status">
                <span>{text}</span>
            </span>
        );
    }
    return null;
}
