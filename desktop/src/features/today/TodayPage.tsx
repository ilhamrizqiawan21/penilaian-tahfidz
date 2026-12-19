import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { CircleDashed, Plus, Search, Users } from 'lucide-react';
import { today_board } from '../../api/client';
import type { TodayBoard } from '../../api/types';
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
    StatusBadge,
    TextInput,
} from '../../components/ui';
import { addDays, formatApproxPages, formatDateLong } from '../../lib/format';
import { describeApiError } from '../../lib/errors';
import { parseTodayShortcut } from '../../lib/shortcuts';
import { HolidayView } from './HolidayView';
import { TodayForm, type TodayFormHandle } from './TodayForm';

type FilterMode = 'all' | 'pending' | 'done';

function rowStatusBadge(row: TodayBoard['rows'][number]) {
    if (row.status === 'pending') {
        return <StatusBadge kind="belum" />;
    }
    if (row.status === 'repeat') {
        return <StatusBadge kind="ulang" />;
    }
    const latest = row.todayLogs.find((l) => !l.voided) ?? row.todayLogs[0];
    if (!latest) {
        return <StatusBadge kind="ziyadah" label="Sudah setor" />;
    }
    const detail = latest.kind === 'murajaah'
        ? `· ${formatApproxPages(latest.summary.pageCount)}`
        : `· ${latest.summary.ayahCount} ayat`;
    return <StatusBadge kind={latest.kind} detail={detail} />;
}

export function TodayPage() {
    const navigate = useNavigate();
    const {
        groups,
        activeGroupId,
        activeDate,
        setActiveDate,
        surahs,
        fluencyLevels,
        juzCache,
        loadJuzMaps,
        invalidateJuzMap,
        dataVersion,
    } = useApp();

    const [board, setBoard] = useState<TodayBoard | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<FilterMode>('all');
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [recordOnHoliday, setRecordOnHoliday] = useState(false);

    const formRef = useRef<TodayFormHandle>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    const loadBoard = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await today_board({
                date: activeDate,
                groupId: activeGroupId || undefined,
            });
            setBoard(res);
            setSelectedId((curr) => {
                if (curr && res.rows.some((r) => r.student.id === curr)) return curr;
                const firstPending = res.rows.find((r) => r.status === 'pending');
                return firstPending?.student.id ?? res.rows[0]?.student.id ?? null;
            });
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.shouldOpenSetup) navigate('/onboarding');
        } finally {
            setLoading(false);
        }
    }, [activeDate, activeGroupId, navigate]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setRecordOnHoliday(false);
            void loadBoard();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadBoard, dataVersion]);

    // Muat peta 30 juz nyata secara bertahap untuk baris yang terlihat
    useEffect(() => {
        if (!board || board.rows.length === 0) return;
        loadJuzMaps(board.rows.map((r) => r.student.id));
    }, [board, loadJuzMaps]);

    const filteredRows = useMemo(() => {
        if (!board) return [];
        const q = query.trim().toLowerCase();
        return board.rows.filter((r) => {
            if (filter === 'pending' && r.status !== 'pending') return false;
            if (filter === 'done' && r.status === 'pending') return false;
            if (q && !r.student.name.toLowerCase().includes(q) && !r.student.code.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [board, filter, query]);

    const selectedRow = useMemo(() => {
        if (!board) return null;
        return board.rows.find((r) => r.student.id === selectedId) ?? filteredRows[0] ?? null;
    }, [board, selectedId, filteredRows]);

    const handleSaved = useCallback(async (studentId: string, advanceNext: boolean) => {
        invalidateJuzMap(studentId);
        try {
            const res = await today_board({
                date: activeDate,
                groupId: activeGroupId || undefined,
            });
            setBoard(res);
            if (advanceNext) {
                const idx = filteredRows.findIndex((r) => r.student.id === studentId);
                const nextInFiltered = idx >= 0 ? filteredRows[idx + 1] : undefined;
                if (nextInFiltered) {
                    setSelectedId(nextInFiltered.student.id);
                } else {
                    const nextPending = res.rows.find((r) => r.status === 'pending' && r.student.id !== studentId);
                    if (nextPending) setSelectedId(nextPending.student.id);
                }
            }
        } catch (err) {
            setError(describeApiError(err).message);
        }
    }, [activeDate, activeGroupId, filteredRows, invalidateJuzMap]);

    // Pintasan keyboard layar Hari ini
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target instanceof HTMLElement ? e.target : null;
            const action = parseTodayShortcut({
                key: e.key,
                ctrlKey: e.ctrlKey,
                metaKey: e.metaKey,
                altKey: e.altKey,
                shiftKey: e.shiftKey,
                targetTagName: target?.tagName,
                targetIsContentEditable: target?.isContentEditable,
            });
            if (!action || action.type === 'toggle_sidebar') return;

            if (action.type === 'focus_search') {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }
            if (action.type === 'prev_student' || action.type === 'next_student') {
                if (filteredRows.length === 0) return;
                e.preventDefault();
                const currIdx = filteredRows.findIndex((r) => r.student.id === selectedRow?.student.id);
                const delta = action.type === 'prev_student' ? -1 : 1;
                const nextIdx = Math.max(0, Math.min(filteredRows.length - 1, currIdx + delta));
                setSelectedId(filteredRows[nextIdx].student.id);
                return;
            }
            if (!selectedRow || !formRef.current) return;

            if (action.type === 'set_kind') {
                e.preventDefault();
                formRef.current.setKind(action.kind);
            } else if (action.type === 'set_fluency_index') {
                e.preventDefault();
                formRef.current.setFluencyByIndex(action.index);
            } else if (action.type === 'increment_mistake') {
                e.preventDefault();
                formRef.current.incrementMistake();
            } else if (action.type === 'decrement_mistake') {
                e.preventDefault();
                formRef.current.decrementMistake();
            } else if (action.type === 'save') {
                e.preventDefault();
                formRef.current.submit(false);
            } else if (action.type === 'save_and_next') {
                e.preventDefault();
                formRef.current.submit(true);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [filteredRows, selectedRow]);

    const groupName = groups.find((g) => g.id === activeGroupId)?.name ?? 'Semua halaqah';
    const isDense = (board?.rows.length ?? 0) > 14;

    const subtitle = board
        ? board.isOffDay
            ? `${formatDateLong(board.date)} · ${board.offDayLabel || 'libur'}`
            : `${formatDateLong(board.date)} · ${board.totals.done} dari ${board.totals.students} santri sudah setor`
        : formatDateLong(activeDate);

    return (
        <AppShell
            crumbs={[{ label: 'Halaqah' }, { label: 'Hari ini' }]}
            showDatePicker
            onShiftDate={(delta) => setActiveDate(addDays(activeDate, delta))}
        >
            <PageHeader title="Hari ini" subtitle={subtitle} />

            {loading && !board && (
                <section className="card card-flush">
                    <SkeletonRows count={8} label="Memuat daftar setoran hari ini…" />
                </section>
            )}

            {error && !loading && (
                <ErrorState
                    title="Daftar hari ini gagal dimuat"
                    message={error}
                    onRetry={() => void loadBoard()}
                />
            )}

            {board && board.isOffDay && !recordOnHoliday && (
                <HolidayView
                    date={board.date}
                    offDayLabel={board.offDayLabel}
                    groupName={groupName}
                    onRecordAnyway={() => setRecordOnHoliday(true)}
                    onGoToDate={(d) => setActiveDate(d)}
                />
            )}

            {board && (!board.isOffDay || recordOnHoliday) && board.rows.length === 0 && (
                <EmptyState
                    icon={<Users size={20} strokeWidth={1.75} />}
                    title={activeGroupId ? `${groupName} belum punya santri` : 'Belum ada santri terdaftar'}
                    description="Tambahkan santri agar bisa mulai mencatat setoran harian."
                    action={
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => navigate('/students')}
                        >
                            Tambah santri
                        </Button>
                    }
                />
            )}

            {board && (!board.isOffDay || recordOnHoliday) && board.rows.length > 0 && (
                <div className="split-today">
                    <section className="card card-flush" aria-label="Daftar halaqah">
                        <div className="toolbar toolbar-bordered">
                            <SegmentedControl
                                ariaLabel="Filter status setoran"
                                value={filter}
                                onChange={setFilter}
                                options={[
                                    { value: 'all', label: `Semua ${board.totals.students}` },
                                    {
                                        value: 'pending',
                                        label: `Belum setor ${board.totals.pending}`,
                                        icon: <CircleDashed size={15} strokeWidth={1.75} style={{ color: 'var(--accent-attention)' }} aria-hidden="true" />,
                                    },
                                    { value: 'done', label: `Sudah setor ${board.totals.done}` },
                                ]}
                            />
                            <div style={{ width: 220, maxWidth: '100%' }}>
                                <TextInput
                                    ref={searchRef}
                                    size="sm"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Cari santri"
                                    icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    trailing={<Kbd>/</Kbd>}
                                    aria-label="Cari santri"
                                />
                            </div>
                        </div>

                        {filteredRows.length === 0 ? (
                            <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted-foreground)', fontSize: 13 }}>
                                Tidak ada santri yang cocok dengan filter ini.
                            </div>
                        ) : (
                            <div className="table-wrap">
                                <table className={isDense ? 'data-table is-dense' : 'data-table'}>
                                    <thead>
                                        <tr>
                                            <th className="col-right" style={{ width: 42 }}>No</th>
                                            <th>Santri</th>
                                            <th style={{ width: 152 }}>Hafalan terakhir</th>
                                            <th className="col-pita" style={{ width: 128 }}>Hafalan 30 juz</th>
                                            <th style={{ width: 168 }}>Setoran hari ini</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredRows.map((row, idx) => {
                                            const isSelected = selectedRow?.student.id === row.student.id;
                                            return (
                                                <tr
                                                    key={row.student.id}
                                                    className={isSelected ? 'is-interactive is-selected' : 'is-interactive'}
                                                    onClick={() => setSelectedId(row.student.id)}
                                                    aria-selected={isSelected}
                                                >
                                                    <td className="col-right col-muted tnum">{idx + 1}</td>
                                                    <td className="col-name">{row.student.name}</td>
                                                    <td className="tnum">
                                                        {row.lastZiyadah ? row.lastZiyadah.label : '—'}
                                                    </td>
                                                    <td className="col-pita">
                                                        <JuzStrip juzMap={juzCache[row.student.id]} size="mini" />
                                                    </td>
                                                    <td>{rowStatusBadge(row)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>

                    {selectedRow && (
                        <TodayForm
                            ref={formRef}
                            row={selectedRow}
                            date={board.date}
                            surahs={surahs}
                            fluencyLevels={fluencyLevels}
                            onSaved={(id, adv) => void handleSaved(id, adv)}
                        />
                    )}
                </div>
            )}
        </AppShell>
    );
}
