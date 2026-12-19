import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChartColumn, CircleCheck, CircleDashed, Download } from 'lucide-react';
import { halaqah_recap, reports_export_csv } from '../../api/client';
import type { HalaqahRecap } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Dialog,
    EmptyState,
    ErrorState,
    Field,
    InfoBanner,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { formatApproxPages, localTodayISO, monthBounds, periodLabel, weekBounds } from '../../lib/format';
import { describeApiError } from '../../lib/errors';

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

    const [exportOpen, setExportOpen] = useState(false);
    const [exportPath, setExportPath] = useState(`/home/rekap-tahfidz-${today}.csv`);
    const [exportBusy, setExportBusy] = useState(false);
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

    const handleExport = async (e: React.FormEvent) => {
        e.preventDefault();
        setExportErr(null);
        setExportMsg(null);
        if (!exportPath.trim().endsWith('.csv')) {
            setExportErr('Jalur berkas harus absolut dan berakhiran .csv.');
            return;
        }
        setExportBusy(true);
        try {
            const res = await reports_export_csv({
                from: bounds.from,
                to: bounds.to,
                path: exportPath.trim(),
            });
            setExportMsg(`Berhasil mengekspor ${res.rows} baris ke ${res.path}`);
        } catch (err) {
            setExportErr(describeApiError(err).message);
        } finally {
            setExportBusy(false);
        }
    };

    const groupName = groups.find((g) => g.id === effectiveGroupId)?.name ?? 'Belum ada halaqah';
    const targetedRows = recap?.rows.filter((r) => r.targetAyahs !== null && r.targetAyahs > 0) ?? [];
    const metCount = targetedRows.filter((r) => r.ziyadahAyahs >= (r.targetAyahs ?? 0)).length;

    return (
        <AppShell crumbs={[{ label: 'Laporan' }, { label: 'Rekap hafalan' }]}>
            <PageHeader
                title="Rekap hafalan"
                subtitle={`${groupName} · ${periodLabel(bounds.from, bounds.to)}${recap ? ` · ${recap.workingDays} hari halaqah` : ''}`}
                actions={
                    <>
                        <SegmentedControl
                            ariaLabel="Periode rekap"
                            size="lg"
                            value={mode}
                            onChange={setMode}
                            options={[
                                { value: 'week', label: 'Pekan ini' },
                                { value: 'month', label: 'Bulan ini' },
                                { value: 'custom', label: 'Atur tanggal' },
                            ]}
                        />
                        <Button
                            variant="secondary"
                            icon={<Download size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => {
                                setExportErr(null);
                                setExportMsg(null);
                                setExportOpen(true);
                            }}
                        >
                            Unduh CSV
                        </Button>
                    </>
                }
            />

            {mode === 'custom' && (
                <div className="row-inline" style={{ gap: 12, flexWrap: 'wrap' }}>
                    <Field label="Dari tanggal" htmlFor="rc-from">
                        <TextInput id="rc-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                    </Field>
                    <Field label="Sampai tanggal" htmlFor="rc-to">
                        <TextInput id="rc-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                    </Field>
                </div>
            )}

            {!activeGroupId && groups.length > 0 && (
                <InfoBanner>
                    <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <span>Menampilkan {groupName}. Pilih kelompok lain di bagian atas untuk membandingkan.</span>
                        <Button variant="link" onClick={() => setActiveGroupId(groups[0].id)}>
                            Kunci ke {groups[0].name}
                        </Button>
                    </div>
                </InfoBanner>
            )}

            <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                Siapa yang belum mencapai target ziyadah {mode === 'month' ? 'bulan ini' : 'pekan ini'}?
            </h2>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label="Memuat rekap hafalan…" />
                </section>
            )}

            {error && !loading && (
                <ErrorState title="Rekap hafalan gagal dimuat" message={error} onRetry={() => void loadRecap()} />
            )}

            {!loading && !error && (!effectiveGroupId || (recap && recap.rows.length === 0)) && (
                <EmptyState
                    icon={<ChartColumn size={20} strokeWidth={1.75} />}
                    title={!effectiveGroupId ? 'Belum ada kelompok halaqah' : 'Belum ada data santri di halaqah ini'}
                    description={!effectiveGroupId ? 'Buat kelompok halaqah dan tambahkan santri terlebih dahulu.' : 'Tambahkan santri ke halaqah ini untuk melihat rekap.'}
                    action={
                        <Link to={!effectiveGroupId ? '/groups' : '/students'} className="btn btn-secondary">
                            {!effectiveGroupId ? 'Buka Kelompok halaqah' : 'Buka Santri'}
                        </Link>
                    }
                />
            )}

            {!loading && !error && recap && recap.rows.length > 0 && (
                <>
                    <section className="card card-flush">
                        <div className="table-wrap">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Santri</th>
                                        <th style={{ width: 240 }}>Ziyadah</th>
                                        <th className="col-right" style={{ width: 96 }}>Murajaah</th>
                                        <th className="col-right" style={{ width: 100 }}>Hari setor</th>
                                        <th className="col-right" style={{ width: 112 }}>Perlu diulang</th>
                                        <th style={{ width: 150 }}>Target</th>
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
                                                <td>
                                                    {hasTarget ? (
                                                        <div className="row-inline" style={{ gap: 10 }}>
                                                            <span className="tnum" style={{ minWidth: 82, fontWeight: 500 }}>
                                                                {r.ziyadahAyahs} / {r.targetAyahs} ayat
                                                            </span>
                                                            <div className="progress-track" style={{ width: 110 }}>
                                                                <div className="progress-fill" style={{ width: `${ratio}%` }} />
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="tnum" style={{ color: r.ziyadahAyahs > 0 ? 'var(--foreground)' : 'var(--muted-foreground)' }}>
                                                            {r.ziyadahAyahs > 0 ? `${r.ziyadahAyahs} ayat` : '—'}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="col-right tnum">{formatApproxPages(r.murajaahPages)}</td>
                                                <td
                                                    className="col-right tnum"
                                                    style={lowAttendance ? { color: 'var(--accent-attention)', fontWeight: 500 } : undefined}
                                                >
                                                    {r.daysLogged} dari {recap.workingDays}
                                                </td>
                                                <td
                                                    className="col-right tnum"
                                                    style={{ color: r.needsRepeat > 0 ? 'var(--accent-attention)' : 'var(--muted-foreground)' }}
                                                >
                                                    {r.needsRepeat > 0 ? r.needsRepeat : '—'}
                                                </td>
                                                <td>
                                                    {!hasTarget ? (
                                                        <span style={{ color: 'var(--muted-foreground)' }}>tanpa target</span>
                                                    ) : ok ? (
                                                        <span className="row-inline" style={{ gap: 6, color: 'var(--success)', fontWeight: 500 }}>
                                                            <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                                                            <span>Tercapai</span>
                                                        </span>
                                                    ) : (
                                                        <span className="row-inline tnum" style={{ gap: 6, color: 'var(--accent-attention)', fontWeight: 500 }}>
                                                            <CircleDashed size={16} strokeWidth={1.75} aria-hidden="true" />
                                                            <span>Kurang {(r.targetAyahs ?? 0) - r.ziyadahAyahs} ayat</span>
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
                            ? `${metCount} dari ${targetedRows.length} santri bertarget sudah tercapai. Klik nama untuk membuka profil dan rekap untuk wali.`
                            : 'Belum ada santri yang diberi target ziyadah pada periode ini. Atur target dari halaman Profil santri.'}
                    </p>
                </>
            )}

            <Dialog
                open={exportOpen}
                onClose={() => setExportOpen(false)}
                closeDisabled={exportBusy}
                title="Unduh laporan penilaian (CSV)"
                maxWidth={440}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setExportOpen(false)} disabled={exportBusy}>Tutup</Button>
                        <Button type="submit" form="export-csv-form" variant="primary" disabled={exportBusy}>
                            {exportBusy ? 'Mengekspor…' : 'Simpan CSV'}
                        </Button>
                    </>
                }
            >
                <form id="export-csv-form" className="stack-md" onSubmit={(e) => void handleExport(e)}>
                    {exportErr && <InfoBanner tone="error">{exportErr}</InfoBanner>}
                    {exportMsg && <InfoBanner>{exportMsg}</InfoBanner>}
                    <Field
                        label="Lokasi berkas (.csv)"
                        htmlFor="csv-path"
                        helper="Sementara isi jalur absolut (pemilih berkas belum tersedia)."
                    >
                        <TextInput
                            id="csv-path"
                            value={exportPath}
                            onChange={(e) => setExportPath(e.target.value)}
                            disabled={exportBusy}
                        />
                    </Field>
                </form>
            </Dialog>
        </AppShell>
    );
}
