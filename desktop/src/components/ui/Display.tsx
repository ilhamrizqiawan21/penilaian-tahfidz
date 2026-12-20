import {
    BookOpen,
    CalendarOff,
    CircleCheck,
    CircleDashed,
    ClipboardCheck,
    Mic,
    Repeat,
    RotateCcw,
    Target,
} from 'lucide-react';
import type { JuzStatus } from '../../api/types';
import { t } from '../../i18n';

export type StatusKind =
    | 'belum'
    | 'ziyadah'
    | 'murajaah'
    | 'tasmi'
    | 'ulang'
    | 'penilaian'
    | 'target'
    | 'libur'
    | 'tercapai'
    | 'dibatalkan';

export function StatusBadge({
    kind,
    label,
    detail,
}: {
    kind: StatusKind;
    label?: string;
    detail?: string;
}) {
    let icon = <CircleDashed size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--accent-attention)' }} />;
    let text = label ?? t('Belum setor');
    let tone = 'status-attention';

    switch (kind) {
        case 'belum':
            break;
        case 'ziyadah':
            icon = <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-1)' }} />;
            text = label ?? t('Ziyadah');
            tone = '';
            break;
        case 'murajaah':
            icon = <Repeat size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-2)' }} />;
            text = label ?? t('Murajaah');
            tone = '';
            break;
        case 'tasmi':
            icon = <Mic size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-3)' }} />;
            text = label ?? t('Tasmi’');
            tone = '';
            break;
        case 'ulang':
            icon = <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--accent-attention)' }} />;
            text = label ?? t('Perlu diulang');
            tone = 'status-attention';
            break;
        case 'penilaian':
            icon = <ClipboardCheck size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-4)' }} />;
            text = label ?? t('Penilaian');
            tone = '';
            break;
        case 'target':
            icon = <Target size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-5)' }} />;
            text = label ?? t('Target');
            tone = '';
            break;
        case 'libur':
            icon = <CalendarOff size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--chart-6)' }} />;
            text = label ?? t('Libur');
            tone = 'status-muted';
            break;
        case 'tercapai':
            icon = <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--success)' }} />;
            text = label ?? t('Tercapai');
            tone = 'status-success';
            break;
        case 'dibatalkan':
            icon = <CircleDashed size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--muted-foreground)' }} />;
            text = label ?? t('Dibatalkan');
            tone = 'status-muted';
            break;
    }

    return (
        <span className={['status-badge', tone].filter(Boolean).join(' ')}>
            {icon}
            <span>{text}</span>
            {detail && <span className="status-badge-detail tnum">{detail}</span>}
        </span>
    );
}

/** Motif identitas: Hafalan 30 juz (tinggi ruas: penuh / setengah / dasar) */
export function JuzStrip({
    juzMap,
    size = 'mini',
    showLegend = false,
}: {
    juzMap: JuzStatus[] | undefined;
    size?: 'mini' | 'large' | 'print';
    showLegend?: boolean;
}) {
    const hasData = Boolean(juzMap && juzMap.length === 30);
    const items: JuzStatus[] = hasData
        ? (juzMap as JuzStatus[])
        : Array.from({ length: 30 }, (_, i) => ({ juz: i + 1, percent: 0, status: 'none' }));

    const memorizedCount = items.filter((x) => x.status === 'memorized').length;
    const partialCount = items.filter((x) => x.status === 'partial').length;
    const ariaLabel = hasData
        ? t('Hafalan 30 juz: {0} hafal, {1} sebagian', memorizedCount, partialCount)
        : t('Hafalan 30 juz: belum tersedia');

    return (
        <div className={size === 'large' ? 'stack-md' : undefined}>
            <div
                className={['juz-strip', size === 'large' ? 'is-large' : '', size === 'print' ? 'is-print' : ''].filter(Boolean).join(' ')}
                role="img"
                aria-label={ariaLabel}
                style={hasData ? undefined : { opacity: 0.45 }}
            >
                {items.map((item) => {
                    const isMajor = item.juz === 1 || item.juz % 5 === 0;
                    const barClass = item.status === 'memorized'
                        ? 'juz-bar is-memorized'
                        : item.status === 'partial'
                            ? 'juz-bar is-partial'
                            : 'juz-bar';
                    const title = hasData
                        ? t('Juz {0}: {1}', item.juz, item.status === 'memorized' ? t('Hafal') : item.status === 'partial' ? t('Sebagian ({0}%)', item.percent) : t('Belum'))
                        : t('Juz {0}: belum tersedia', item.juz);
                    return (
                        <div key={item.juz} className="juz-cell" title={title}>
                            <div className="juz-bar-slot">
                                <span className={barClass} />
                            </div>
                            {size === 'large' && (
                                <span className={isMajor ? 'juz-label is-major tnum' : 'juz-label tnum'}>
                                    {item.juz}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
            {showLegend && (
                <div className="juz-legend">
                    <span className="juz-legend-item"><span className="juz-legend-swatch is-full" aria-hidden="true" />{t('Hafal')}</span>
                    <span className="juz-legend-item"><span className="juz-legend-swatch is-partial" aria-hidden="true" />{t('Sebagian')}</span>
                    <span className="juz-legend-item"><span className="juz-legend-swatch is-none" aria-hidden="true" />{t('Belum')}</span>
                </div>
            )}
        </div>
    );
}
