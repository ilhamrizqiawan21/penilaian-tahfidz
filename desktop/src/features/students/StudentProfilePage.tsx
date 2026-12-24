import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Archive, BookOpen, ClipboardCheck, Ellipsis, FileText, Mic, Pencil, Plus, Repeat, RotateCcw } from 'lucide-react';
import {
    recitation_logs_list,
    student_archive,
    student_get,
    student_progress,
    student_restore,
} from '../../api/client';
import type { RecitationLog, StudentDetail, StudentProgress } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Dialog,
    ErrorState,
    IconButton,
    JuzStrip,
    PageHeader,
    SkeletonRows,
} from '../../components/ui';
import { formatApproxPages, formatDate, formatDayMonth, formatDecimal, formatInteger } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { usePhone } from '../../lib/usePhone';
import { StudentDialog } from './StudentDialog';
import { TargetDialog } from './TargetDialog';
import { WeeklyChart } from './WeeklyChart';
import { t } from '../../i18n';

export function StudentProfilePage() {
    const { studentId = '' } = useParams();
    const navigate = useNavigate();
    const { groups, refreshGroups, dataVersion } = useApp();

    const [detail, setDetail] = useState<StudentDetail | null>(null);
    const [progress, setProgress] = useState<StudentProgress | null>(null);
    const [logs, setLogs] = useState<RecitationLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [editOpen, setEditOpen] = useState(false);
    const [targetOpen, setTargetOpen] = useState(false);
    const phone = usePhone();
    const [menuOpen, setMenuOpen] = useState(false);
    const [archiveConfirm, setArchiveConfirm] = useState(false);
    const [busy, setBusy] = useState(false);

    const loadProfile = useCallback(async () => {
        if (!studentId) return;
        setLoading(true);
        setError(null);
        try {
            const [d, p, l] = await Promise.all([
                student_get({ id: studentId }),
                student_progress({ studentId, weeks: 12 }),
                recitation_logs_list({ studentId, limit: 8 }),
            ]);
            setDetail(d);
            setProgress(p);
            setLogs(l.items);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, [studentId]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadProfile();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadProfile, dataVersion]);

    const handleArchiveToggle = async () => {
        if (!detail) return;
        setBusy(true);
        try {
            if (detail.archived) await student_restore({ id: detail.id });
            else await student_archive({ id: detail.id });
            setArchiveConfirm(false);
            await refreshGroups();
            await loadProfile();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    const memorizedJuz = progress?.juzMap.filter((j) => j.status === 'memorized').length ?? 0;
    const partialJuz = progress?.juzMap.filter((j) => j.status === 'partial').length ?? 0;
    const totalWeeklyAyah = progress?.weekly.reduce((sum, w) => sum + w.ziyadahAyahs, 0) ?? 0;
    const avgWeekly = progress && progress.weekly.length > 0
        ? Math.round(totalWeeklyAyah / progress.weekly.length)
        : 0;
    const groupText = detail?.groups.map((g) => g.name).join(', ') || t('Tanpa halaqah');
    const guardianText = detail?.guardianName ? t('wali: {0}', detail.guardianName) : t('wali belum diisi');

    return (
        <AppShell
            crumbs={[
                { label: t('Halaqah') },
                { label: t('Santri'), to: '/students' },
                { label: detail?.name ?? t('Profil santri') },
            ]}
            showGroupPicker={false}
        >
            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label={t('Memuat profil santri…')} />
                </section>
            )}

            {error && !loading && (
                <ErrorState
                    title={t('Profil santri gagal dimuat')}
                    message={error}
                    onRetry={() => void loadProfile()}
                />
            )}

            {!loading && !error && detail && progress && (
                <>
                    <PageHeader
                        backTo="/students"
                        backLabel={t('Santri')}
                        title={detail.name}
                        subtitle={`${detail.code} · ${groupText} · ${guardianText}${detail.archived ? t(' · Sudah keluar') : ''}`}
                        actions={phone ? (
                            <IconButton label={t('Pilihan santri')} onClick={() => setMenuOpen(true)}>
                                <Ellipsis size={20} strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                        ) : (
                            <>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Pencil size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    onClick={() => setEditOpen(true)}
                                    disabled={detail.archived}
                                >
                                    {t('Ubah data')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={detail.archived
                                        ? <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                                        : <Archive size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    onClick={() => setArchiveConfirm(true)}
                                >
                                    {detail.archived ? t('Aktifkan kembali') : t('Tandai keluar')}
                                </Button>
                                <Button
                                    variant="secondary"
                                    onClick={() => navigate(`/reports/guardian/${detail.id}`)}
                                >
                                    {t('Rekap untuk wali')}
                                </Button>
                                {!detail.archived && (
                                    <Button
                                        variant="primary"
                                        icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        onClick={() => navigate('/today')}
                                    >
                                        {t('Catat setoran')}
                                    </Button>
                                )}
                            </>
                        )}
                    />

                    <div className="split-profile">
                        <div className="stack-lg" style={{ minWidth: 0 }}>
                            <Card title={t('Hafalan 30 juz')} className="profile-summary">
                                <div className="row-inline" style={{ gap: 36, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                                    <div>
                                        <div className="tnum" style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>
                                            {formatInteger(progress.uniqueAyahs)}
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{t('ayat hafal')}</div>
                                    </div>
                                    <div>
                                        <div className="tnum" style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>
                                            {formatApproxPages(progress.uniquePages)}
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                            {memorizedJuz} {t('juz penuh ·')} {partialJuz} {t('sebagian')}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="tnum" style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>
                                            {progress.lastZiyadah ? progress.lastZiyadah.summary.label : '—'}
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                            {progress.lastZiyadah
                                                ? t('hafalan terakhir, {0}', formatDayMonth(progress.lastZiyadah.loggedOn))
                                                : t('belum ada setoran ziyadah')}
                                        </div>
                                    </div>
                                </div>
                                <div className="juz-scroll">
                                    <JuzStrip juzMap={progress.juzMap} size="large" showLegend />
                                </div>
                            </Card>

                            <Card
                                title={t('Berapa ayat ziyadah tiap pekan? (12 pekan terakhir)')}
                                right={
                                    <span className="tnum" style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                                        {t('rata-rata')} {avgWeekly} {t('ayat')}
                                    </span>
                                }
                            >
                                <WeeklyChart weekly={progress.weekly} />
                            </Card>

                            {progress.repeatedMistakes.length > 0 && (
                                <Card title={t('Ayat yang sering keliru saat penilaian')}>
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>{t('Ayat')}</th>
                                                <th className="col-right" style={{ width: 90 }}>{t('Kesalahan')}</th>
                                                <th className="col-right" style={{ width: 90 }}>{t('Penilaian')}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {progress.repeatedMistakes.map((m) => (
                                                <tr key={m.ayah}>
                                                    <td className="tnum">{m.label}</td>
                                                    <td className="col-right tnum">{m.events}</td>
                                                    <td className="col-right col-muted tnum">{m.sessions}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </Card>
                            )}
                        </div>

                        <div className="stack-lg">
                            <Card
                                className="profile-target"
                                title={t('Target')}
                                right={
                                    !detail.archived && (
                                        <Button variant="link" onClick={() => setTargetOpen(true)}>{t('Ubah')}</Button>
                                    )
                                }
                            >
                                {progress.targets.length === 0 ? (
                                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                                        {t('Belum ada target khusus untuk santri ini.')}
                                    </p>
                                ) : (
                                    <div className="stack-md">
                                        {progress.targets.map((tp) => {
                                            const pct = Math.min(100, Math.max(0, tp.percent));
                                            return (
                                                <div key={tp.target.id} className="stack-sm" style={{ gap: 6 }}>
                                                    <div className="row-between" style={{ fontSize: 13 }}>
                                                        <span className="row-inline" style={{ gap: 6, fontWeight: 500 }}>
                                                            {tp.target.kind === 'ziyadah'
                                                                ? <BookOpen size={15} strokeWidth={1.75} style={{ color: 'var(--chart-1)' }} aria-hidden="true" />
                                                                : <Repeat size={15} strokeWidth={1.75} style={{ color: 'var(--chart-2)' }} aria-hidden="true" />}
                                                            {tp.target.kind === 'ziyadah' ? t('Ziyadah') : t('Murajaah')}
                                                        </span>
                                                        <span className="tnum" style={{ color: 'var(--muted-foreground)' }}>
                                                            {formatDecimal(tp.achieved, { trimZeros: true })} {t('dari')}{' '}
                                                            {formatDecimal(tp.target.amount, { trimZeros: true })}{' '}
                                                            {tp.target.unit === 'ayah' ? t('ayat') : t('hlm')} ·{' '}
                                                            {tp.target.period === 'week' ? t('pekan ini') : t('hari ini')}
                                                        </span>
                                                    </div>
                                                    <div className="progress-track">
                                                        <div
                                                            className={tp.met ? 'progress-fill is-success' : 'progress-fill'}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </Card>

                            <Card title={t('Riwayat setoran')}>
                                {logs.length === 0 ? (
                                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                                        {t('Belum ada setoran yang tercatat.')}
                                    </p>
                                ) : (
                                    <div>
                                        {logs.map((log, i) => {
                                            const icon = log.kind === 'ziyadah'
                                                ? <BookOpen size={16} strokeWidth={1.75} style={{ color: 'var(--chart-1)', flexShrink: 0 }} aria-hidden="true" />
                                                : log.kind === 'murajaah'
                                                    ? <Repeat size={16} strokeWidth={1.75} style={{ color: 'var(--chart-2)', flexShrink: 0 }} aria-hidden="true" />
                                                    : <Mic size={16} strokeWidth={1.75} style={{ color: 'var(--chart-3)', flexShrink: 0 }} aria-hidden="true" />;
                                            const repeat = log.fluency?.needsRepeat;
                                            return (
                                                <div
                                                    key={log.id}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 10,
                                                        padding: '8px 0',
                                                        borderBottom: i === logs.length - 1 ? 0 : '1px solid var(--border)',
                                                        opacity: log.voided ? 0.55 : 1,
                                                    }}
                                                >
                                                    {icon}
                                                    <div style={{ minWidth: 0, flex: 1 }}>
                                                        <div className="tnum" style={{ fontSize: 13, fontWeight: 500, textDecoration: log.voided ? 'line-through' : undefined }}>
                                                            {log.summary.label}
                                                        </div>
                                                        <div
                                                            className="tnum"
                                                            style={{
                                                                fontSize: 12,
                                                                color: repeat ? 'var(--accent-attention)' : 'var(--muted-foreground)',
                                                            }}
                                                        >
                                                            {formatDayMonth(log.loggedOn)}
                                                            {log.fluency ? ` · ${log.fluency.name}` : ''}
                                                            {log.mistakeCount !== null ? t(' · salah {0}', log.mistakeCount) : ''}
                                                            {log.voided ? t(' · dibatalkan') : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </Card>

                            <Card title={t('Penilaian terakhir')}>
                                {progress.assessments.latest.length === 0 ? (
                                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                                        {t('Belum ada penilaian yang tercatat.')}
                                    </p>
                                ) : (
                                    <div className="stack-sm">
                                        {progress.assessments.latest.slice(0, 3).map((a) => (
                                            <Link
                                                key={a.assessmentId}
                                                to={`/assessments/${a.assessmentId}`}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 10,
                                                    textDecoration: 'none',
                                                    color: 'inherit',
                                                    padding: '4px 0',
                                                }}
                                            >
                                                <ClipboardCheck size={16} strokeWidth={1.75} style={{ color: 'var(--chart-4)', flexShrink: 0 }} aria-hidden="true" />
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div className="tnum" style={{ fontSize: 13, fontWeight: 600 }}>
                                                        {a.activityName} · {formatDecimal(a.displayScore, { trimZeros: true })}
                                                    </div>
                                                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                                        {formatDate(a.assessedAt)}
                                                        {a.grade ? ` · ${a.grade}` : ''}
                                                        {a.passed === true ? t(' · lulus') : a.passed === false ? t(' · belum lulus') : ''}
                                                    </div>
                                                </div>
                                            </Link>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        </div>
                    </div>

                    {phone && !detail.archived && (
                        <div className="phone-actions">
                            <Button
                                variant="primary"
                                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                onClick={() => navigate('/today')}
                            >
                                {t('Catat setoran')}
                            </Button>
                        </div>
                    )}

                    <Dialog open={menuOpen} closable onClose={() => setMenuOpen(false)} title={t('Pilihan santri')}>
                        <button type="button" className="sheet-option" onClick={() => navigate(`/reports/guardian/${detail.id}`)}>
                            <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
                            <span>{t('Rekap untuk wali')}</span>
                        </button>
                        <button
                            type="button"
                            className="sheet-option"
                            disabled={detail.archived}
                            onClick={() => { setMenuOpen(false); setEditOpen(true); }}
                        >
                            <Pencil size={20} strokeWidth={1.75} aria-hidden="true" />
                            <span>{t('Ubah data')}</span>
                        </button>
                        <button
                            type="button"
                            className="sheet-option"
                            onClick={() => { setMenuOpen(false); setArchiveConfirm(true); }}
                        >
                            {detail.archived
                                ? <RotateCcw size={20} strokeWidth={1.75} aria-hidden="true" />
                                : <Archive size={20} strokeWidth={1.75} aria-hidden="true" />}
                            <span>{detail.archived ? t('Aktifkan kembali') : t('Tandai keluar')}</span>
                        </button>
                    </Dialog>

                    <StudentDialog
                        open={editOpen}
                        onClose={() => setEditOpen(false)}
                        groups={groups}
                        defaultGroupId={detail.groups[0]?.id ?? ''}
                        suggestedCode={detail.code}
                        editing={detail}
                        onSaved={() => {
                            void loadProfile();
                            void refreshGroups();
                        }}
                    />

                    <TargetDialog
                        open={targetOpen}
                        onClose={() => setTargetOpen(false)}
                        studentId={detail.id}
                        targets={detail.targets}
                        onSaved={() => void loadProfile()}
                    />

                    <Dialog
                        open={archiveConfirm}
                        onClose={() => setArchiveConfirm(false)}
                        closeDisabled={busy}
                        title={detail.archived ? t('Aktifkan kembali {0}?', detail.name) : t('Tandai {0} sudah keluar?', detail.name)}
                        maxWidth={400}
                        actions={
                            <>
                                <Button variant="ghost" onClick={() => setArchiveConfirm(false)} disabled={busy}>{t('Batal')}</Button>
                                <Button
                                    variant={detail.archived ? 'primary' : 'destructive'}
                                    onClick={() => void handleArchiveToggle()}
                                    disabled={busy}
                                >
                                    {busy ? t('Memproses…') : detail.archived ? t('Aktifkan kembali') : t('Tandai keluar')}
                                </Button>
                            </>
                        }
                    >
                        <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            {detail.archived
                                ? t('Santri akan muncul kembali di daftar aktif dan dapat dimasukkan ke kelompok halaqah.')
                                : t('Santri akan dikeluarkan dari kelompok halaqah aktif. Riwayat setoran dan penilaian tetap tersimpan.')}
                        </p>
                    </Dialog>
                </>
            )}
        </AppShell>
    );
}
