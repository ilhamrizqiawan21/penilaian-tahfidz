import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ClipboardCheck, Download, Plus, Search } from 'lucide-react';
import { assessments_list, pick_save_path, reports_export_csv } from '../../api/client';
import type { AssessmentListItem } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    EmptyState,
    ErrorState,
    InfoBanner,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
    StatusBadge,
    TextInput,
} from '../../components/ui';
import { formatDayMonth, formatDecimal, localTodayISO } from '../../lib/format';
import { describeApiError, errorText } from '../../lib/errors';
import { StartAssessmentDialog } from './StartAssessmentDialog';

const SEARCH_DELAY_MS = 180;

type StatusTab = 'all' | 'draft' | 'final' | 'cancelled';

export function AssessmentsListPage() {
    const navigate = useNavigate();
    const { dataVersion } = useApp();
    const [tab, setTab] = useState<StatusTab>('all');
    const [query, setQuery] = useState('');
    const [items, setItems] = useState<AssessmentListItem[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [startOpen, setStartOpen] = useState(false);
    const [exportBusy, setExportBusy] = useState(false);
    const [exportNote, setExportNote] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    const search = query.trim();
    const requestRef = useRef(0);

    const loadList = useCallback(async (cursor?: string) => {
        // Jawaban pencarian lama tidak boleh menimpa hasil yang lebih baru
        const request = ++requestRef.current;
        if (cursor) setLoadingMore(true);
        else {
            setLoading(true);
            setError(null);
        }
        try {
            const res = await assessments_list({
                status: tab === 'all' ? undefined : tab,
                query: search || undefined,
                cursor,
                limit: 50,
            });
            if (request !== requestRef.current) return;
            setItems((prev) => (cursor ? [...prev, ...res.items] : res.items));
            setNextCursor(res.nextCursor);
        } catch (err) {
            if (request === requestRef.current) setError(describeApiError(err).message);
        } finally {
            if (request === requestRef.current) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, [tab, search]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadList();
        }, search ? SEARCH_DELAY_MS : 0);
        return () => window.clearTimeout(timer);
    }, [loadList, search, dataVersion]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tag = (e.target instanceof HTMLElement ? e.target.tagName : '').toUpperCase();
            if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const handleExport = async () => {
        setExportNote(null);
        setExportBusy(true);
        try {
            const path = await pick_save_path('csv', `penilaian-${localTodayISO()}.csv`);
            if (path === null) return;
            const res = await reports_export_csv({ path });
            setExportNote({ tone: 'info', text: `${res.rows} penilaian selesai tersimpan di ${res.path}` });
        } catch (err) {
            setExportNote({ tone: 'error', text: errorText(err) });
        } finally {
            setExportBusy(false);
        }
    };

    const draftCount = items.filter((i) => i.status === 'draft').length;

    return (
        <AppShell crumbs={[{ label: 'Halaqah' }, { label: 'Penilaian' }]} showGroupPicker={false}>
            <PageHeader
                title="Penilaian"
                subtitle="Ujian dan tasmi’ yang dinilai dengan kriteria nilai. Setoran harian dicatat di Hari ini."
                actions={
                    <>
                        <Button
                            variant="secondary"
                            disabled={exportBusy}
                            icon={<Download size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => void handleExport()}
                        >
                            {exportBusy ? 'Menyimpan…' : 'Unduh CSV'}
                        </Button>
                        <Button
                            variant="primary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => setStartOpen(true)}
                        >
                            Mulai penilaian
                        </Button>
                    </>
                }
            />

            {exportNote && (
                <InfoBanner tone={exportNote.tone === 'error' ? 'error' : undefined}>{exportNote.text}</InfoBanner>
            )}

            <div className="toolbar">
                <SegmentedControl
                    ariaLabel="Filter status penilaian"
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: 'all', label: 'Semua' },
                        { value: 'draft', label: draftCount > 0 ? `Belum selesai ${draftCount}` : 'Belum selesai' },
                        { value: 'final', label: 'Selesai' },
                        { value: 'cancelled', label: 'Dibatalkan' },
                    ]}
                />
                <div style={{ width: 240, maxWidth: '100%' }}>
                    <TextInput
                        ref={searchRef}
                        size="sm"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Cari santri"
                        icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                        aria-label="Cari penilaian"
                    />
                </div>
            </div>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={6} label="Memuat daftar penilaian…" />
                </section>
            )}

            {error && !loading && (
                <ErrorState
                    title="Daftar penilaian gagal dimuat"
                    message={error}
                    onRetry={() => void loadList()}
                />
            )}

            {!loading && !error && items.length === 0 && search && (
                <EmptyState
                    icon={<Search size={20} strokeWidth={1.75} />}
                    title="Tidak ada penilaian yang cocok"
                    description={`Tidak ada santri atau kegiatan yang cocok dengan “${search}” pada filter ini.`}
                    action={
                        <Button variant="secondary" onClick={() => setQuery('')}>
                            Hapus pencarian
                        </Button>
                    }
                />
            )}

            {!loading && !error && items.length === 0 && !search && (
                <EmptyState
                    icon={<ClipboardCheck size={20} strokeWidth={1.75} />}
                    title="Belum ada penilaian"
                    description="Mulai penilaian untuk mencatat ujian atau tasmi’ menggunakan kriteria nilai."
                    action={
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => setStartOpen(true)}
                        >
                            Mulai penilaian
                        </Button>
                    }
                />
            )}

            {!loading && !error && items.length > 0 && (
                <section className="card card-flush">
                    <div className="table-wrap">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th style={{ width: 112 }}>Tanggal</th>
                                    <th>Santri</th>
                                    <th style={{ width: 140 }}>Kegiatan</th>
                                    <th style={{ width: 180 }}>Rentang</th>
                                    <th className="col-right" style={{ width: 72 }}>Nilai</th>
                                    <th style={{ width: 148 }}>Predikat</th>
                                    <th className="col-right" style={{ width: 112 }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item) => {
                                    const isDraft = item.status === 'draft';
                                    const isCancelled = item.status === 'cancelled' || item.voided;
                                    return (
                                        <tr key={item.assessmentId}>
                                            <td className="col-muted tnum">{formatDayMonth(item.assessedAt)}</td>
                                            <td className="col-name">{item.student.name}</td>
                                            <td>{item.activityName}</td>
                                            <td className="tnum">{item.actualLabel ?? '—'}</td>
                                            <td className="col-right tnum" style={{ fontWeight: 600 }}>
                                                {isDraft || isCancelled ? '—' : formatDecimal(item.displayScore, { trimZeros: true })}
                                            </td>
                                            <td>
                                                {isDraft ? (
                                                    <StatusBadge kind="belum" label={item.currentFinalId ? 'Revisi belum selesai' : 'Belum selesai'} />
                                                ) : isCancelled ? (
                                                    <span style={{ color: 'var(--muted-foreground)' }}>—</span>
                                                ) : (
                                                    <span
                                                        style={{
                                                            fontWeight: 500,
                                                            color: item.passed === false ? 'var(--accent-attention)' : 'var(--foreground)',
                                                        }}
                                                    >
                                                        {item.grade ?? (item.passed ? 'Lulus' : 'Belum lulus')}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="col-right">
                                                {isCancelled && item.status === 'cancelled' ? (
                                                    <span style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>Dibatalkan</span>
                                                ) : (
                                                    <Link
                                                        to={`/assessments/${item.assessmentId}`}
                                                        className="btn-link"
                                                    >
                                                        {isDraft ? 'Lanjutkan' : item.voided ? 'Dibatalkan' : 'Lihat'}
                                                    </Link>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {nextCursor && (
                        <div style={{ padding: 12, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center' }}>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={loadingMore}
                                onClick={() => void loadList(nextCursor)}
                            >
                                {loadingMore ? 'Memuat…' : 'Muat lebih banyak'}
                            </Button>
                        </div>
                    )}
                </section>
            )}

            <StartAssessmentDialog
                open={startOpen}
                onClose={() => setStartOpen(false)}
                onCreated={(id) => navigate(`/assessments/${id}`)}
            />
        </AppShell>
    );
}
