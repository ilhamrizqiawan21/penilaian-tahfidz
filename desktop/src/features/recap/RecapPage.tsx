import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChartColumn, CircleCheck, CircleDashed, Ellipsis, FileSpreadsheet, FileText } from 'lucide-react';
import { halaqah_recap, halaqah_recap_export, pick_save_path } from '../../api/client';
import type { HalaqahRecap } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Dialog,
    EmptyState,
    ErrorState,
    Field,
    IconButton,
    InfoBanner,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { formatApproxPages, localTodayISO, monthBounds, periodLabel, weekBounds } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { usePhone } from '../../lib/usePhone';
import { t } from '../../i18n';

type ExportFormat = 'xlsx' | 'pdf';
type RangeMode = 'week' | 'month' | 'custom';

export function RecapPage() {
    const { groups, activeGroupId, setActiveGroupId, settings, dataVersion } = useApp();
    const today = localTodayISO();
    const weekStart = settings?.weekStartsOn ?? 'monday';

    const [mode, setMode] = useState<RangeMode>('week');
    const [customFrom, setCustomFrom] = useState(() => weekBounds(today, weekStart).from);
    const [customTo, setCustomTo] = useState(today);
    const [recap, setRecap] = useState<HalaqahRecap | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const phone = usePhone();
    const [menuOpen, setMenuOpen] = useState(false);
    const [exporting, setExporting] = useState<ExportFormat | null>(null);
    const [exportMsg, setExportMsg] = useState<string | null>(null);
    const [exportErr, setExportErr] = useState<string | null>(null);

    const effectiveGroupId = activeGroupId || groups[0]?.id || '';
    const bounds = mode === 'week'
        ? weekBounds(today, weekStart)
        : mode === 'month'
            ? monthBounds(today)
            : { from: customFrom, to: customTo };

    const loadRecap = useCallback(async () => {
        if (!effectiveGroupId) {
            setRecap(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const res = await halaqah_recap({
                groupId: effectiveGroupId,
                from: bounds.from,
                to: bounds.to,
            });
            setRecap(res);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, [effectiveGroupId, bounds.from, bounds.to]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadRecap();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadRecap, dataVersion]);

    const handleExport = async (format: ExportFormat) => {
        if (exporting || !effectiveGroupId) return;
        setExportErr(null);
        setExportMsg(null);
        setExporting(format);
        try {
            const defaultName = `rekap-hafalan-${bounds.from}-sampai-${bounds.to}.${format}`;
            const path = await pick_save_path(format, defaultName);
            if (path === null) {
                return;
            }
            const res = await halaqah_recap_export({
                groupId: effectiveGroupId,
                from: bounds.from,
                to: bounds.to,
                path,
                format,
            });
            setExportMsg(t('Rekap {0} santri tersimpan di {1}', res.rows, res.path));
        } catch (err) {
            setExportErr(describeApiError(err).message);
        } finally {
            setExporting(null);
        }
    };

    const groupName = groups.find((g) => g.id === effectiveGroupId)?.name ?? t('Belum ada halaqah');
    const targetedRows = recap?.rows.filter((r) => r.targetAyahs !== null && r.targetAyahs > 0) ?? [];
    const metCount = targetedRows.filter((r) => r.ziyadahAyahs >= (r.targetAyahs ?? 0)).length;

    const exportDisabled = exporting !== null || loading || !recap || recap.rows.length === 0;

    const periodPicker = (
        <SegmentedControl
            ariaLabel={t('Periode rekap')}
            size="lg"
            fullWidth={phone}
            value={mode}
            onChange={setMode}
            options={[
                { value: 'week', label: t('Pekan ini') },
                { value: 'month', label: t('Bulan ini') },
                { value: 'custom', label: t('Atur tanggal') },
            ]}
        />
    );

    const saveAs = (format: ExportFormat) => {
        setMenuOpen(false);
        void handleExport(format);
    };

    return (
        <AppShell crumbs={[{ label: t('Laporan') }, { label: t('Rekap hafalan') }]}>
            <PageHeader
                title={t('Rekap hafalan')}
                subtitle={`${groupName} · ${periodLabel(bounds.from, bounds.to)}${recap ? t(' · {0} hari halaqah', recap.workingDays) : ''}`}
                actions={phone ? (
                    <IconButton label={t('Unduh rekap')} disabled={exportDisabled} onClick={() => setMenuOpen(true)}>
                        <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" />
                    </IconButton>
                ) : (
                    <>
                        {periodPicker}
                        <Button
                            variant="secondary"
                            disabled={exportDisabled}
                            icon={<FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => void handleExport('xlsx')}
                        >
                            {exporting === 'xlsx' ? t('Menyimpan…') : t('Unduh Excel')}
                        </Button>
                        <Button
                            variant="secondary"
                            disabled={exportDisabled}
                            icon={<FileText size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => void handleExport('pdf')}
                        >
                            {exporting === 'pdf' ? t('Menyimpan…') : t('Unduh PDF')}
                        </Button>
                    </>
                )}
            />

            {phone && periodPicker}

            {exportErr && <InfoBanner tone="error">{exportErr}</InfoBanner>}
            {exportMsg && <InfoBanner>{exportMsg}</InfoBanner>}

            {mode === 'custom' && (
                <div className="row-inline" style={{ gap: 12, flexWrap: 'wrap' }}>
                    <Field label={t('Dari tanggal')} htmlFor="rc-from">
                        <TextInput id="rc-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                    </Field>
                    <Field label={t('Sampai tanggal')} htmlFor="rc-to">
                        <TextInput id="rc-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                    </Field>
                </div>
            )}

            {!activeGroupId && groups.length > 0 && (
                <InfoBanner>
                    <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <span>{t('Menampilkan')} {groupName}{t('. Pilih kelompok lain di bagian atas untuk membandingkan.')}</span>
                        <Button variant="link" onClick={() => setActiveGroupId(groups[0].id)}>
                            {t('Kunci ke')} {groups[0].name}
                        </Button>
                    </div>
                </InfoBanner>
            )}

            <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                {t('Siapa yang belum mencapai target ziyadah')} {mode === 'month' ? t('bulan ini') : mode === 'week' ? t('pekan ini') : t('pada periode ini')}?
            </h2>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label={t('Memuat rekap hafalan…')} />
                </section>
            )}

            {error && !loading && (
                <ErrorState title={t('Rekap hafalan gagal dimuat')} message={error} onRetry={() => void loadRecap()} />
            )}

            {!loading && !error && (!effectiveGroupId || (recap && recap.rows.length === 0)) && (
                <EmptyState
                    icon={<ChartColumn size={20} strokeWidth={1.75} />}
                    title={!effectiveGroupId ? t('Belum ada kelompok halaqah') : t('Belum ada data santri di halaqah ini')}
                    description={!effectiveGroupId ? t('Buat kelompok halaqah dan tambahkan santri terlebih dahulu.') : t('Tambahkan santri ke halaqah ini untuk melihat rekap.')}
                    action={
                        <Link to={!effectiveGroupId ? '/groups' : '/students'} className="btn btn-secondary">
                            {!effectiveGroupId ? t('Buka Kelompok halaqah') : t('Buka Santri')}
                        </Link>
                    }
                />
            )}

            {!loading && !error && recap && recap.rows.length > 0 && (
                <>
                    <section className="card card-flush">
                        <div className="table-wrap">
                            <table className="data-table is-cards is-recap">
                                <thead>
                                    <tr>
                                        <th>{t('Santri')}</th>
                                        <th style={{ width: 240 }}>{t('Ziyadah')}</th>
                                        <th className="col-right" style={{ width: 96 }}>{t('Murajaah')}</th>
                                        <th className="col-right" style={{ width: 100 }}>{t('Hari setor')}</th>
                                        <th className="col-right" style={{ width: 112 }}>{t('Perlu diulang')}</th>
                                        <th style={{ width: 150 }}>{t('Target')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {recap.rows.map((r) => {
                                        const hasTarget = r.targetAyahs !== null && r.targetAyahs > 0;
                                        const ok = hasTarget && r.ziyadahAyahs >= (r.targetAyahs ?? 0);
                                        const ratio = hasTarget ? Math.min(100, Math.round((r.ziyadahAyahs / (r.targetAyahs ?? 1)) * 100)) : 0;
                                        const lowAttendance = recap.workingDays > 0 && r.daysLogged <= Math.floor(recap.workingDays / 2);
                                        return (
                                            <tr key={r.studentId}>
                                                <td className="col-name">
                                                    <Link to={`/students/${r.studentId}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                                                        {r.name}
                                                    </Link>
                                                </td>
                                                <td data-label={t('Ziyadah')}>
                                                    {hasTarget ? (
                                                        <div className="row-inline" style={{ gap: 10 }}>
                                                            <span className="tnum" style={{ minWidth: 82, fontWeight: 500 }}>
                                                                {r.ziyadahAyahs} / {r.targetAyahs} {t('ayat')}
                                                            </span>
                                                            <div className="progress-track" style={{ width: 110 }}>
                                                                <div className="progress-fill" style={{ width: `${ratio}%` }} />
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="tnum" style={{ color: r.ziyadahAyahs > 0 ? 'var(--foreground)' : 'var(--muted-foreground)' }}>
                                                            {r.ziyadahAyahs > 0 ? t('{0} ayat', r.ziyadahAyahs) : '—'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="col-right tnum" data-label={t('Murajaah')}>{formatApproxPages(r.murajaahPages)}</td>
                                                <td
                                                    className="col-right tnum"
                                                    data-label={t('Hari setor')}
                                                    style={lowAttendance ? { color: 'var(--accent-attention)', fontWeight: 500 } : undefined}
                                                >
                                                    {r.daysLogged} {t('dari')} {recap.workingDays}
                                                </td>
                                                <td
                                                    className="col-right tnum"
                                                    data-label={t('Perlu diulang')}
                                                    style={{ color: r.needsRepeat > 0 ? 'var(--accent-attention)' : 'var(--muted-foreground)' }}
                                                >
                                                    {r.needsRepeat > 0 ? r.needsRepeat : '—'}
                                                </td>
                                                <td className="card-status">
                                                    {!hasTarget ? (
                                                        <span style={{ color: 'var(--muted-foreground)' }}>{t('tanpa target')}</span>
                                                    ) : ok ? (
                                                        <span className="row-inline" style={{ gap: 6, color: 'var(--success)', fontWeight: 500 }}>
                                                            <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                                                            <span>{t('Tercapai')}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="row-inline tnum" style={{ gap: 6, color: 'var(--accent-attention)', fontWeight: 500 }}>
                                                            <CircleDashed size={16} strokeWidth={1.75} aria-hidden="true" />
                                                            <span>{t('Kurang')} {(r.targetAyahs ?? 0) - r.ziyadahAyahs} {t('ayat')}</span>
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>
                    <p className="helper-footer">
                        {targetedRows.length > 0
                            ? t('{0} dari {1} santri bertarget sudah tercapai. Klik nama untuk membuka profil dan rekap untuk wali.', metCount, targetedRows.length)
                            : t('Belum ada santri yang diberi target ziyadah pada periode ini. Atur target dari halaman Profil santri.')}
                    </p>
                </>
            )}

            <Dialog open={menuOpen} closable onClose={() => setMenuOpen(false)} title={t('Unduh rekap')}>
                <button type="button" className="sheet-option" onClick={() => saveAs('xlsx')}>
                    <FileSpreadsheet size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('Unduh Excel')}</span>
                </button>
                <button type="button" className="sheet-option" onClick={() => saveAs('pdf')}>
                    <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('Unduh PDF')}</span>
                </button>
            </Dialog>
        </AppShell>
    );
}
