import { CalendarOff, ChevronLeft, Plus } from 'lucide-react';
import { Button } from '../../components/ui';
import { addDays, formatDateLong } from '../../lib/format';
import { t } from '../../i18n';

export function HolidayView({
    date,
    offDayLabel,
    groupName,
    onRecordAnyway,
    onGoToDate,
}: {
    date: string;
    offDayLabel: string | null;
    groupName: string;
    onRecordAnyway: () => void;
    onGoToDate: (date: string) => void;
}) {
    const prevDate = addDays(date, -1);
    const label = offDayLabel || t('Hari libur');
    const dayName = formatDateLong(date).split(',')[0];

    return (
        <div
            style={{
                display: 'flex',
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: '32px 16px',
            }}
        >
            <div
                className="card"
                style={{
                    maxWidth: 460,
                    width: '100%',
                    padding: 32,
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: 10,
                }}
            >
                <CalendarOff size={20} strokeWidth={1.75} style={{ color: 'var(--chart-6)' }} aria-hidden="true" />
                <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                    {dayName} {label.toLowerCase()}
                </h2>
                <p style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                    {groupName} {t('tidak berjalan hari ini, jadi tidak ada yang ditandai belum setor. Bila ada santri yang tetap setor, catat seperti biasa.')}
                </p>
                <div className="row-inline" style={{ marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Button
                        variant="secondary"
                        icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={onRecordAnyway}
                    >
                        {t('Catat setoran tetap')}
                    </Button>
                    <Button
                        variant="ghost"
                        icon={<ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => onGoToDate(prevDate)}
                    >
                        {t('Ke hari sebelumnya')}
                    </Button>
                </div>
            </div>
        </div>
    );
}
