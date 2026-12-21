import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarOff, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { calendar_get, off_day_remove, off_day_set, weekly_off_days_set } from '../../api/client';
import type { Calendar } from '../../api/types';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Checkbox,
    Dialog,
    ErrorState,
    Field,
    IconButton,
    InfoBanner,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { formatDateShortDay, isoWeekdayOf, localTodayISO, monthLabel, shiftMonth, weekdayName, weekdayOrder } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { useApp } from '../../state/AppContext';
import { msg, t } from '../../i18n';

const WEEKDAY_SHORT = [msg('Sen'), msg('Sel'), msg('Rab'), msg('Kam'), msg('Jum'), msg('Sab'), msg('Ahd')];

export function CalendarPage() {
    const { settings } = useApp();
    const weekdays = weekdayOrder(settings?.weekStartsOn ?? 'monday');
    const today = localTodayISO();
    const [month, setMonth] = useState(() => today.slice(0, 7));
    const requestedMonth = useRef(month);
    const requestId = useRef(0);
    const [calendar, setCalendar] = useState<Calendar | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [addOpen, setAddOpen] = useState(false);
    const [newDay, setNewDay] = useState(today);
    const [newLabel, setNewLabel] = useState('');
    const [busy, setBusy] = useState(false);
    const [savingWeekdays, setSavingWeekdays] = useState(false);
    const savingWeekdaysRef = useRef(false);

    const loadCal = useCallback(async () => {
        if (month !== requestedMonth.current) return;
        const id = ++requestId.current;
        setLoading(true);
        setError(null);
        try {
            const res = await calendar_get({ month });
            if (id === requestId.current) setCalendar(res);
        } catch (err) {
            if (id === requestId.current) setError(describeApiError(err).message);
        } finally {
            if (id === requestId.current) setLoading(false);
        }
    }, [month]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadCal();
        }, 0);
        return () => {
            window.clearTimeout(timer);
            requestId.current += 1;
        };
    }, [loadCal]);

    const navigateMonth = (offset: number) => {
        requestedMonth.current = shiftMonth(requestedMonth.current, offset);
        requestId.current += 1;
        setMonth(requestedMonth.current);
    };

    const handleToggleWeekday = async (isoDay: number, checked: boolean) => {
        if (!calendar || savingWeekdaysRef.current) return;
        const next = checked
            ? [...new Set([...calendar.weeklyOffDays, isoDay])].sort((a, b) => a - b)
            : calendar.weeklyOffDays.filter((d) => d !== isoDay);
        savingWeekdaysRef.current = true;
        setSavingWeekdays(true);
        try {
            await weekly_off_days_set({ weekdays: next });
            setCalendar((current) => current ? { ...current, weeklyOffDays: next } : current);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            savingWeekdaysRef.current = false;
            setSavingWeekdays(false);
        }
    };

    const handleAddOffDay = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDay) return;
        setBusy(true);
        try {
            await off_day_set({ day: newDay, label: newLabel.trim() || null });
            setAddOpen(false);
            setNewLabel('');
            await loadCal();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    const handleRemoveOffDay = async (day: string) => {
        try {
            await off_day_remove({ day });
            await loadCal();
        } catch (err) {
            setError(describeApiError(err).message);
        }
    };

    // Kolom pertama mengikuti awal pekan di Pengaturan
    const [yearNum, monthNum] = month.split('-').map(Number);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
    const startOffset = weekdays.indexOf(isoWeekdayOf(`${month}-01`));
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const specialMap = new Map<string, string | null>();
    calendar?.offDays.forEach((o) => specialMap.set(o.day, o.label));

    return (
        <AppShell crumbs={[{ label: t('Persiapan') }, { label: t('Kalender libur') }]} showGroupPicker={false}>
            {loading && !calendar && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label={t('Memuat kalender libur…')} />
                </section>
            )}
            {error && !loading && (
                <ErrorState title={t('Kalender libur gagal dimuat')} message={error} onRetry={() => void loadCal()} />
            )}

            {calendar && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 310px', gap: 16, alignItems: 'start' }}>
                    <Card>
                        <div className="toolbar" style={{ paddingBottom: 8 }}>
                            <div className="row-inline" style={{ gap: 8 }}>
                                <IconButton label={t('Bulan sebelumnya')} onClick={() => navigateMonth(-1)}>
                                    <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                                <h1 style={{ fontSize: 16, fontWeight: 600, minWidth: 140, textAlign: 'center' }}>
                                    {monthLabel(month)}
                                </h1>
                                <IconButton label={t('Bulan berikutnya')} onClick={() => navigateMonth(1)}>
                                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                </IconButton>
                            </div>
                            <span className="row-inline" style={{ gap: 6, fontSize: 12, color: 'var(--muted-foreground)' }}>
                                <CalendarOff size={16} strokeWidth={1.75} style={{ color: 'var(--chart-6)' }} aria-hidden="true" />
                                {t('hari libur')}
                            </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                            {weekdays.map((d) => (
                                <div key={d} style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)', textAlign: 'center', padding: '4px 0' }}>
                                    {t(WEEKDAY_SHORT[d - 1])}
                                </div>
                            ))}
                            {Array.from({ length: totalCells }, (_, idx) => {
                                const dayNum = idx - startOffset + 1;
                                if (dayNum < 1 || dayNum > daysInMonth) {
                                    return <div key={`empty-${idx}`} style={{ height: 68 }} />;
                                }
                                const iso = `${month}-${String(dayNum).padStart(2, '0')}`;
                                const isoWeek = weekdays[idx % 7];
                                const isWeekly = calendar.weeklyOffDays.includes(isoWeek);
                                const isSpecial = specialMap.has(iso);
                                const isOff = isWeekly || isSpecial;
                                const isToday = iso === today;
                                const label = isSpecial
                                    ? (specialMap.get(iso) || t('Libur khusus'))
                                    : isWeekly ? t('Libur pekanan') : '';
                                return (
                                    <button
                                        key={iso}
                                        type="button"
                                        onClick={() => {
                                            setNewDay(iso);
                                            setNewLabel(specialMap.get(iso) ?? '');
                                            setAddOpen(true);
                                        }}
                                        style={{
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'flex-start',
                                            gap: 4,
                                            height: 68,
                                            padding: 6,
                                            borderRadius: 6,
                                            border: '1px solid var(--border)',
                                            background: isOff ? 'var(--background)' : 'var(--card)',
                                            textAlign: 'left',
                                        }}
                                    >
                                        <span
                                            className="tnum"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                width: 22,
                                                height: 22,
                                                borderRadius: '50%',
                                                fontSize: 12,
                                                fontWeight: isToday ? 700 : 500,
                                                background: isToday ? 'var(--primary)' : 'transparent',
                                                color: isToday ? 'var(--primary-foreground)' : isOff ? 'var(--chart-6)' : 'var(--foreground)',
                                            }}
                                        >
                                            {dayNum}
                                        </span>
                                        {label && (
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    fontWeight: 500,
                                                    color: 'var(--chart-6)',
                                                    lineHeight: 1.2,
                                                    overflow: 'hidden',
                                                    display: '-webkit-box',
                                                    WebkitLineClamp: 2,
                                                    WebkitBoxOrient: 'vertical',
                                                }}
                                            >
                                                {label}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </Card>

                    <div className="stack-lg">
                        <Card title={t('Libur pekanan')} compact>
                            <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                {t('Hari halaqah tidak berjalan setiap pekan.')}
                            </p>
                            <div className="stack-sm" style={{ gap: 2 }}>
                                {weekdays.map((isoDay) => (
                                    <Checkbox
                                        key={isoDay}
                                        label={weekdayName(isoDay)}
                                        checked={calendar.weeklyOffDays.includes(isoDay)}
                                        disabled={savingWeekdays}
                                        onChange={(checked) => void handleToggleWeekday(isoDay, checked)}
                                    />
                                ))}
                            </div>
                        </Card>

                        <Card title={t('Libur khusus')} compact>
                            {calendar.offDays.length === 0 ? (
                                <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    {t('Belum ada libur khusus pada bulan ini.')}
                                </p>
                            ) : (
                                <div className="stack-sm">
                                    {calendar.offDays.map((o) => (
                                        <div key={o.day} className="row-between">
                                            <div>
                                                <div className="tnum" style={{ fontSize: 13, fontWeight: 600 }}>
                                                    {formatDateShortDay(o.day)}
                                                </div>
                                                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                                    {o.label || t('Libur khusus')}
                                                </div>
                                            </div>
                                            <IconButton label={t('Hapus libur {0}', o.day)} onClick={() => void handleRemoveOffDay(o.day)}>
                                                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                                            </IconButton>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <Button
                                variant="secondary"
                                fullWidth
                                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                onClick={() => {
                                    setNewDay(today);
                                    setNewLabel('');
                                    setAddOpen(true);
                                }}
                            >
                                {t('Tambah hari libur')}
                            </Button>
                        </Card>

                        <InfoBanner>
                            {t('Hari libur tidak dihitung pada hari setor, target harian, dan runtun setoran.')}
                        </InfoBanner>
                    </div>
                </div>
            )}

            <Dialog
                open={addOpen}
                onClose={() => setAddOpen(false)}
                closeDisabled={busy}
                title={t('Tambah hari libur khusus')}
                maxWidth={400}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setAddOpen(false)} disabled={busy}>{t('Batal')}</Button>
                        <Button type="submit" form="offday-form" variant="primary" disabled={busy}>
                            {busy ? t('Menyimpan…') : t('Simpan')}
                        </Button>
                    </>
                }
            >
                <form id="offday-form" className="stack-md" onSubmit={(e) => void handleAddOffDay(e)}>
                    <Field label={t('Tanggal')} htmlFor="od-day">
                        <TextInput id="od-day" type="date" value={newDay} onChange={(e) => setNewDay(e.target.value)} />
                    </Field>
                    <Field label={t('Keterangan')} htmlFor="od-label">
                        <TextInput
                            id="od-label"
                            value={newLabel}
                            onChange={(e) => setNewLabel(e.target.value)}
                            placeholder={t('Mis. Ujian semester atau libur hari raya')}
                        />
                    </Field>
                </form>
            </Dialog>
        </AppShell>
    );
}
