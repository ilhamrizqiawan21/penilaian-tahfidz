import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Copy, Printer } from 'lucide-react';
import { guardian_report, guardian_report_text } from '../../api/client';
import { loadAllStudents } from '../../api/allStudents';
import type { GuardianReport, Student } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Checkbox,
    ErrorState,
    Field,
    JuzStrip,
    SegmentedControl,
    Select,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { formatApproxPages, formatDate, formatDecimal, localTodayISO, monthBounds, periodLabel, weekBounds } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { t } from '../../i18n';

export function GuardianReportPage() {
    const { studentId: routeStudentId } = useParams();
    const navigate = useNavigate();
    const { settings } = useApp();
    const today = localTodayISO();
    const weekStart = settings?.weekStartsOn ?? 'monday';

    const [students, setStudents] = useState<Student[]>([]);
    const [selectedId, setSelectedId] = useState(routeStudentId ?? '');
    const [mode, setMode] = useState<'week' | 'month' | 'custom'>('month');
    const [customFrom, setCustomFrom] = useState(() => monthBounds(today).from);
    const [customTo, setCustomTo] = useState(today);

    const [showLogs, setShowLogs] = useState(true);
    const [showTargets, setShowTargets] = useState(true);
    const [showAssessments, setShowAssessments] = useState(true);
    const [showNote, setShowNote] = useState(true);

    const [report, setReport] = useState<GuardianReport | null>(null);
    const [waText, setWaText] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const bounds = mode === 'week'
        ? weekBounds(today, weekStart)
        : mode === 'month'
            ? monthBounds(today)
            : { from: customFrom, to: customTo };

    useEffect(() => {
        loadAllStudents({ includeArchived: false })
            .then((list) => {
                setStudents(list);
                if (!selectedId && list[0]) setSelectedId(list[0].id);
            })
            .catch(() => {
                /* ditangani oleh loadReport */
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (routeStudentId && routeStudentId !== selectedId) {
            const timer = window.setTimeout(() => setSelectedId(routeStudentId), 0);
            return () => window.clearTimeout(timer);
        }
    }, [routeStudentId, selectedId]);

    const loadReport = useCallback(async () => {
        if (!selectedId) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const [rep, wa] = await Promise.all([
                guardian_report({ studentId: selectedId, from: bounds.from, to: bounds.to }),
                guardian_report_text({ studentId: selectedId, from: bounds.from, to: bounds.to }),
            ]);
            setReport(rep);
            setWaText(wa.text);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, [selectedId, bounds.from, bounds.to]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadReport();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadReport, settings?.language]);

    const handleCopyWa = async () => {
        try {
            await navigator.clipboard.writeText(waText);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            /* fallback jika izin clipboard dibatasi */
        }
    };

    const memorizedJuz = report?.juzMap.filter((j) => j.status === 'memorized').length ?? 0;
    const logNotes = report?.logs.filter((l) => l.notes?.trim()) ?? [];

    return (
        <AppShell
            crumbs={[
                { label: t('Laporan'), to: '/reports/recap' },
                { label: t('Rekap untuk wali') },
            ]}
            showGroupPicker={false}
        >
            <div className="split-guardian">
                <Card title={t('Rekap untuk wali')} className="guardian-settings-card">
                    <Field label={t('Santri')} htmlFor="gr-student">
                        <Select
                            id="gr-student"
                            value={selectedId}
                            onChange={(e) => {
                                setSelectedId(e.target.value);
                                navigate(`/reports/guardian/${e.target.value}`, { replace: true });
                            }}
                        >
                            {students.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Periode')} helper={periodLabel(bounds.from, bounds.to)}>
                        <SegmentedControl
                            ariaLabel={t('Periode rekap wali')}
                            fullWidth
                            size="lg"
                            value={mode}
                            onChange={setMode}
                            options={[
                                { value: 'week', label: t('Pekan') },
                                { value: 'month', label: t('Bulan') },
                                { value: 'custom', label: t('Atur') },
                            ]}
                        />
                    </Field>
                    {mode === 'custom' && (
                        <div className="stack-sm">
                            <Field label={t('Dari')} htmlFor="gr-from">
                                <TextInput id="gr-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                            </Field>
                            <Field label={t('Sampai')} htmlFor="gr-to">
                                <TextInput id="gr-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                            </Field>
                        </div>
                    )}
                    <div className="stack-sm" style={{ gap: 2 }}>
                        <span style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{t('Yang dimuat')}</span>
                        <Checkbox label={t('Setoran harian')} checked={showLogs} onChange={setShowLogs} />
                        <Checkbox label={t('Target')} checked={showTargets} onChange={setShowTargets} />
                        <Checkbox label={t('Penilaian')} checked={showAssessments} onChange={setShowAssessments} />
                        <Checkbox label={t('Catatan guru')} checked={showNote} onChange={setShowNote} />
                    </div>
                    <div className="stack-sm" style={{ marginTop: 8 }}>
                        <Button
                            variant="primary"
                            fullWidth
                            icon={<Printer size={16} strokeWidth={1.75} aria-hidden="true" />}
                            disabled={!report}
                            onClick={() => window.print()}
                        >
                            {t('Cetak atau simpan PDF')}
                        </Button>
                        <Button
                            variant="secondary"
                            fullWidth
                            icon={<Copy size={16} strokeWidth={1.75} aria-hidden="true" />}
                            disabled={!waText}
                            onClick={() => void handleCopyWa()}
                        >
                            {copied ? t('Teks disalin') : t('Salin teks WhatsApp')}
                        </Button>
                    </div>
                </Card>

                <div className="stack-sm" style={{ alignItems: 'center', minWidth: 0 }}>
                    <span className="no-print" style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                        {t('Pratinjau cetak · A4')}
                    </span>
                    {loading && (
                        <div className="card" style={{ width: '100%' }}>
                            <SkeletonRows count={6} label={t('Menyiapkan rekap untuk wali…')} />
                        </div>
                    )}
                    {error && !loading && (
                        <ErrorState title={t('Rekap wali gagal dimuat')} message={error} onRetry={() => void loadReport()} />
                    )}
                    {!loading && !error && report && (
                        <article className="a4-preview" aria-label={t('Pratinjau cetak A4')}>
                            <div style={{ borderBottom: '1px solid #dce1dd', paddingBottom: 8 }}>
                                <div style={{ fontSize: 14, fontWeight: 700 }}>
                                    {report.institutionName ? `${report.institutionName} · ` : ''}{t('Rekap Hafalan')}
                                </div>
                                <div className="tnum" style={{ fontSize: 10, color: '#565d57' }}>
                                    {t('Periode')} {periodLabel(report.period.from, report.period.to)}
                                </div>
                            </div>
                            <div className="row-inline" style={{ gap: 8 }}>
                                <strong style={{ fontSize: 13 }}>{report.student.name}</strong>
                                <span className="tnum" style={{ fontSize: 10, color: '#565d57' }}>{report.student.code}</span>
                            </div>
                            <div style={{ fontSize: 10, fontWeight: 600 }}>{t('Hafalan 30 juz')}</div>
                            <JuzStrip juzMap={report.juzMap} size="print" />
                            <div className="tnum" style={{ fontSize: 10, color: '#565d57' }}>
                                {memorizedJuz} {t('juz penuh')}
                            </div>
                            <div>
                                <div className="a4-line">
                                    <span style={{ color: '#565d57' }}>{t('Ziyadah')}</span>
                                    <strong className="tnum">
                                        {report.totals.ziyadahAyahs} {t('ayat (')}{formatApproxPages(report.totals.ziyadahPages)})
                                    </strong>
                                </div>
                                <div className="a4-line">
                                    <span style={{ color: '#565d57' }}>{t('Murajaah')}</span>
                                    <strong className="tnum">{formatApproxPages(report.totals.murajaahPages)}</strong>
                                </div>
                                <div className="a4-line">
                                    <span style={{ color: '#565d57' }}>{t('Hari setor')}</span>
                                    <strong className="tnum">
                                        {report.totals.logDays} {t('dari')} {report.totals.activeDays} {t('hari')}
                                    </strong>
                                </div>
                            </div>

                            {showTargets && report.targets.length > 0 && (
                                <div>
                                    <div style={{ fontSize: 10, fontWeight: 600, marginBottom: 4 }}>{t('Target')}</div>
                                    {report.targets.map((tp) => (
                                        <div key={tp.target.id} className="a4-line">
                                            <span style={{ color: '#565d57' }}>
                                                {tp.target.kind === 'ziyadah' ? t('Ziyadah') : t('Murajaah')}
                                            </span>
                                            <strong className="tnum">
                                                {formatDecimal(tp.achieved, { trimZeros: true })} / {formatDecimal(tp.expected, { trimZeros: true })}{' '}
                                                {tp.target.unit === 'ayah' ? t('ayat') : t('hlm')} ({tp.met ? t('tercapai') : t('belum tercapai')})
                                                <span style={{ fontWeight: 400, color: '#565d57' }}>
                                                    {' '}· {formatDecimal(tp.target.amount, { trimZeros: true })} {tp.target.unit === 'ayah' ? t('ayat') : t('hlm')} {t('per')} {tp.target.period === 'week' ? t('pekan') : t('hari')}
                                                </span>
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {showLogs && report.logs.length > 0 && (
                                <div>
                                    <div style={{ fontSize: 10, fontWeight: 600, marginBottom: 4 }}>{t('Setoran harian')}</div>
                                    {report.logs.slice(0, 12).map((l) => (
                                        <div key={l.id} className="a4-line">
                                            <span className="tnum" style={{ color: '#565d57' }}>
                                                {formatDate(l.loggedOn)} · {l.kind === 'ziyadah' ? t('Ziyadah') : l.kind === 'murajaah' ? t('Murajaah') : t('Tasmi’')}
                                            </span>
                                            <strong className="tnum">{l.summary.label}</strong>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {showAssessments && report.assessments.length > 0 && (
                                <div>
                                    <div style={{ fontSize: 10, fontWeight: 600, marginBottom: 4 }}>{t('Penilaian')}</div>
                                    {report.assessments.map((a) => (
                                        <div key={a.assessmentId} className="a4-line">
                                            <span style={{ color: '#565d57' }}>
                                                {a.activityName} · {formatDate(a.assessedAt)}
                                            </span>
                                            <strong className="tnum">
                                                {formatDecimal(a.displayScore, { trimZeros: true })}{a.grade ? ` · ${a.grade}` : ''}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {showNote && (report.teacherNote || logNotes.length > 0) && (
                                <div>
                                    <div style={{ fontSize: 10, fontWeight: 600, marginBottom: 2 }}>{t('Catatan guru')}</div>
                                    {report.teacherNote && <p>{report.teacherNote}</p>}
                                    {logNotes.map((l) => (
                                        <p key={l.id}>
                                            <span className="tnum" style={{ color: '#565d57' }}>{formatDate(l.loggedOn)}:</span> {l.notes}
                                        </p>
                                    ))}
                                </div>
                            )}

                            {report.footer && <p style={{ color: '#565d57' }}>{report.footer}</p>}

                            <div style={{ marginTop: 'auto', paddingTop: 24, display: 'flex', justifyContent: 'flex-end' }}>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 10, color: '#565d57' }}>{t('Guru halaqah')}</div>
                                    <div style={{ height: 32 }} />
                                    <strong style={{ fontSize: 10 }}>{report.teacherName || '—'}</strong>
                                </div>
                            </div>
                        </article>
                    )}
                </div>

                <Card title={t('Teks WhatsApp')} className="guardian-wa-card">
                    <pre
                        style={{
                            margin: 0,
                            padding: 12,
                            borderRadius: 6,
                            background: 'var(--background)',
                            fontFamily: 'inherit',
                            fontSize: 13,
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                        }}
                    >
                        {waText || t('Pilih santri untuk menyiapkan teks WhatsApp.')}
                    </pre>
                    <p className="helper-footer">
                        {t('Salin teks ini, lalu tempel di percakapan WhatsApp dengan wali. Aplikasi tidak mengirim pesan sendiri.')}
                    </p>
                </Card>
            </div>
        </AppShell>
    );
}
