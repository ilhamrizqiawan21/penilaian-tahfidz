import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Search, Users } from 'lucide-react';
import { student_progress, students_list } from '../../api/client';
import type { Student, StudentProgress } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    EmptyState,
    ErrorState,
    JuzStrip,
    Kbd,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { diffDays, formatApproxPages, formatDayMonth, localTodayISO } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { StudentDialog } from './StudentDialog';
import { TransferGroupDialog } from './TransferGroupDialog';

function nextSuggestedCode(existing: Student[]): string {
    let maxNum = existing.length;
    for (const s of existing) {
        const match = /(\d+)$/.exec(s.code);
        if (match) {
            const n = Number(match[1]);
            if (n > maxNum) maxNum = n;
        }
    }
    return `MT-${String(maxNum + 1).padStart(3, '0')}`;
}

export function StudentsPage() {
    const { groups, activeGroupId, refreshGroups, juzCache, dataVersion } = useApp();
    const [tab, setTab] = useState<'active' | 'archived'>('active');
    const [query, setQuery] = useState('');
    const [items, setItems] = useState<Student[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [progressMap, setProgressMap] = useState<Record<string, StudentProgress>>({});

    const [addOpen, setAddOpen] = useState(false);
    const [transferOpen, setTransferOpen] = useState(false);
    const searchRef = useRef<HTMLInputElement>(null);

    const loadStudents = useCallback(async (cursor?: string) => {
        if (cursor) setLoadingMore(true);
        else {
            setLoading(true);
            setError(null);
        }
        try {
            const res = await students_list({
                query: query.trim() || undefined,
                groupId: activeGroupId || undefined,
                includeArchived: tab === 'archived',
                cursor,
                limit: 50,
            });
            const filtered = tab === 'archived'
                ? res.items.filter((s) => s.archived)
                : res.items.filter((s) => !s.archived);
            setItems((prev) => (cursor ? [...prev, ...filtered] : filtered));
            setNextCursor(res.nextCursor);
            if (!cursor) setSelectedIds(new Set());
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [query, activeGroupId, tab]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadStudents();
        }, query ? 180 : 0);
        return () => window.clearTimeout(timer);
    }, [loadStudents, query, dataVersion]);

    // Muat progres ringkas nyata tiap santri untuk kolom hafalan terakhir, total, dan setor terakhir
    useEffect(() => {
        const missing = items.filter((s) => !progressMap[s.id] && !s.archived).map((s) => s.id);
        if (missing.length === 0) return;
        let cancelled = false;
        const run = async () => {
            const batch = 6;
            for (let i = 0; i < missing.length; i += batch) {
                const slice = missing.slice(i, i + batch);
                const results = await Promise.all(
                    slice.map(async (id) => {
                        try {
                            const prog = await student_progress({ studentId: id, weeks: 1 });
                            return [id, prog] as const;
                        } catch {
                            return null;
                        }
                    }),
                );
                if (cancelled) return;
                const updates: Record<string, StudentProgress> = {};
                for (const r of results) {
                    if (r) updates[r[0]] = r[1];
                }
                if (Object.keys(updates).length > 0) {
                    setProgressMap((prev) => ({ ...prev, ...updates }));
                }
            }
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [items, progressMap]);

    // Pintasan '/' untuk fokus kotak cari
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target instanceof HTMLElement ? e.target.tagName : '').toUpperCase();
            if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const todayIso = localTodayISO();
    const lateStudents = useMemo(() => {
        return items.filter((s) => {
            const last = progressMap[s.id]?.lastZiyadah?.loggedOn;
            return last && diffDays(last, todayIso) > 2;
        });
    }, [items, progressMap, todayIso]);

    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleAll = () => {
        if (selectedIds.size === items.length) setSelectedIds(new Set());
        else setSelectedIds(new Set(items.map((s) => s.id)));
    };

    const groupName = groups.find((g) => g.id === activeGroupId)?.name ?? 'Semua halaqah';
    const selectedStudents = items.filter((s) => selectedIds.has(s.id));

    return (
        <AppShell crumbs={[{ label: 'Halaqah' }, { label: 'Santri' }]}>
            <PageHeader
                title="Santri"
                subtitle={`${groupName} · ${items.length} santri ${tab === 'active' ? 'aktif' : 'sudah keluar'}`}
                actions={
                    <>
                        {tab === 'active' && selectedIds.size > 0 && (
                            <Button variant="secondary" onClick={() => setTransferOpen(true)}>
                                Pindah halaqah ({selectedIds.size})
                            </Button>
                        )}
                        <Button
                            variant="primary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => setAddOpen(true)}
                        >
                            Tambah santri
                        </Button>
                    </>
                }
            />

            <div className="toolbar">
                <SegmentedControl
                    ariaLabel="Status santri"
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: 'active', label: 'Aktif' },
                        { value: 'archived', label: 'Sudah keluar' },
                    ]}
                />
                <div style={{ width: 280, maxWidth: '100%' }}>
                    <TextInput
                        ref={searchRef}
                        size="sm"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Cari nama, kode, atau wali"
                        icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                        trailing={<Kbd>/</Kbd>}
                        aria-label="Cari santri"
                    />
                </div>
            </div>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={8} label="Memuat daftar santri…" />
                </section>
            )}

            {error && !loading && (
                <ErrorState
                    title="Daftar santri gagal dimuat"
                    message={error}
                    onRetry={() => void loadStudents()}
                />
            )}

            {!loading && !error && items.length === 0 && (
                <EmptyState
                    icon={<Users size={20} strokeWidth={1.75} />}
                    title={query ? 'Tidak ada santri yang cocok' : tab === 'active' ? `${groupName} belum punya santri` : 'Belum ada santri yang keluar'}
                    description={query ? 'Coba kata kunci nama, kode, atau wali yang berbeda.' : 'Tambahkan santri agar bisa mencatat setoran harian.'}
                    action={tab === 'active' && !query ? (
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => setAddOpen(true)}
                        >
                            Tambah santri
                        </Button>
                    ) : undefined}
                />
            )}

            {!loading && !error && items.length > 0 && (
                <section className="card card-flush">
                    <div className="table-wrap">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    {tab === 'active' && (
                                        <th style={{ width: 38 }}>
                                            <input
                                                type="checkbox"
                                                aria-label="Pilih semua santri"
                                                checked={selectedIds.size > 0 && selectedIds.size === items.length}
                                                onChange={toggleAll}
                                                style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                                            />
                                        </th>
                                    )}
                                    <th className="col-right" style={{ width: 42 }}>No</th>
                                    <th>Nama santri</th>
                                    <th style={{ width: 80 }}>Kode</th>
                                    <th style={{ width: 150 }}>Wali santri</th>
                                    <th style={{ width: 156 }}>Hafalan terakhir</th>
                                    <th style={{ width: 128 }}>Hafalan 30 juz</th>
                                    <th style={{ width: 92 }}>Total hafal</th>
                                    <th style={{ width: 110 }}>Setor terakhir</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((s, idx) => {
                                    const prog = progressMap[s.id];
                                    const lastLogDate = prog?.lastZiyadah?.loggedOn ?? prog?.lastMurajaah?.loggedOn ?? null;
                                    const daysGap = lastLogDate ? diffDays(lastLogDate, todayIso) : null;
                                    const isLate = daysGap !== null && daysGap > 2;
                                    return (
                                        <tr key={s.id} className={selectedIds.has(s.id) ? 'is-selected' : undefined}>
                                            {tab === 'active' && (
                                                <td>
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Pilih ${s.name}`}
                                                        checked={selectedIds.has(s.id)}
                                                        onChange={() => toggleSelect(s.id)}
                                                        style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                                                    />
                                                </td>
                                            )}
                                            <td className="col-right col-muted tnum">{idx + 1}</td>
                                            <td className="col-name">
                                                <Link
                                                    to={`/students/${s.id}`}
                                                    style={{ color: 'inherit', textDecoration: 'none' }}
                                                >
                                                    {s.name}
                                                </Link>
                                            </td>
                                            <td className="col-muted tnum">{s.code}</td>
                                            <td>{s.guardianName || '—'}</td>
                                            <td className="tnum">{prog?.lastZiyadah?.summary.label ?? '—'}</td>
                                            <td>
                                                <JuzStrip juzMap={prog?.juzMap ?? juzCache[s.id]} size="mini" />
                                            </td>
                                            <td className="tnum nowrap">
                                                {prog ? formatApproxPages(prog.uniquePages) : '—'}
                                            </td>
                                            <td
                                                className="tnum nowrap"
                                                style={isLate ? { color: 'var(--accent-attention)', fontWeight: 500 } : lastLogDate === todayIso ? undefined : { color: 'var(--muted-foreground)' }}
                                            >
                                                {lastLogDate ? formatDayMonth(lastLogDate, todayIso) : '—'}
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
                                onClick={() => void loadStudents(nextCursor)}
                            >
                                {loadingMore ? 'Memuat…' : 'Muat lebih banyak'}
                            </Button>
                        </div>
                    )}
                </section>
            )}

            {tab === 'active' && lateStudents.length > 0 && (
                <p className="helper-footer">
                    {lateStudents.length} santri belum setor lebih dari 2 hari berturut-turut (ditandai oranye).
                </p>
            )}

            <StudentDialog
                open={addOpen}
                onClose={() => setAddOpen(false)}
                groups={groups}
                defaultGroupId={activeGroupId}
                suggestedCode={nextSuggestedCode(items)}
                onSaved={() => {
                    void loadStudents();
                    void refreshGroups();
                }}
            />

            <TransferGroupDialog
                open={transferOpen}
                onClose={() => setTransferOpen(false)}
                students={selectedStudents}
                groups={groups}
                onDone={() => {
                    void loadStudents();
                    void refreshGroups();
                }}
            />
        </AppShell>
    );
}
