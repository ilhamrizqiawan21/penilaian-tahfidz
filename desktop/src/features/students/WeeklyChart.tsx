import type { StudentProgress } from '../../api/types';
import { formatCompactDayMonth } from '../../lib/format';
import { t } from '../../i18n';

export function WeeklyChart({ weekly }: { weekly: StudentProgress['weekly'] }) {
    if (weekly.length === 0) {
        return (
            <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                {t('Belum ada riwayat setoran pekanan untuk ditampilkan.')}
            </p>
        );
    }

    const maxVal = Math.max(1, ...weekly.map((w) => w.ziyadahAyahs));

    return (
        <div
            role="img"
            aria-label={t('Grafik jumlah ayat ziyadah tiap pekan')}
            style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${weekly.length}, minmax(0, 1fr))`,
                gap: 6,
                alignItems: 'end',
                paddingTop: 8,
            }}
        >
            {weekly.map((w) => {
                const isHolidayOnly = w.ziyadahAyahs === 0 && w.activeDays === 0 && w.offDays > 0;
                const heightPx = Math.max(2, Math.round((120 * w.ziyadahAyahs) / maxVal));
                return (
                    <div
                        key={w.weekStart}
                        className="week-column"
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 4,
                            minWidth: 0,
                        }}
                    >
                        <span
                            className="tnum"
                            style={{
                                fontSize: 11,
                                fontWeight: 500,
                                color: w.ziyadahAyahs > 0 ? 'var(--foreground)' : 'var(--muted-foreground)',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {isHolidayOnly ? t('libur') : w.ziyadahAyahs}
                        </span>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'flex-end',
                                justifyContent: 'center',
                                width: '100%',
                                height: 120,
                            }}
                        >
                            <span
                                style={{
                                    width: '100%',
                                    maxWidth: 28,
                                    height: heightPx,
                                    borderRadius: 3,
                                    background: w.ziyadahAyahs > 0 ? 'var(--chart-1)' : 'var(--border)',
                                }}
                            />
                        </div>
                        <span
                            className="tnum week-label"
                            style={{
                                fontSize: 11,
                                color: 'var(--muted-foreground)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                maxWidth: '100%',
                            }}
                        >
                            {formatCompactDayMonth(w.weekStart)}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
