import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Plus, Search, Users } from 'lucide-react';
import { students_list } from '../../api/client';
import type { Student, StudentListItem } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    EmptyState,
    ErrorState,
    JuzStrip,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { describeApiError } from '../../lib/errors';
import { usePhone } from '../../lib/usePhone';
import { StudentDialog } from './StudentDialog';
import { TransferGroupDialog } from './TransferGroupDialog';
import { t } from '../../i18n';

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
    const { groups, activeGroupId, refreshGroups, dataVersion } = useApp();
    const [tab, setTab] = useState<'active' | 'archived'>('active');
    const [query, setQuery] = useState('');
    const [items, setItems] = useState<StudentListItem[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

    const [addOpen, setAddOpen] = useState(false);
    const phone = usePhone();
    /** Di ponsel kotak centang baru muncul setelah guru menekan Pilih. */
    const [picking, setPicking] = useState(false);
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

    const togglePicking = () => {
        setSelectedIds(new Set());
        setPicking((on) => !on);
    };

    const showChecks = tab === 'active' && (!phone || picking);
    const groupName = groups.find((g) => g.id === activeGroupId)?.name ?? t('Semua halaqah');
    const selectedStudents = items.filter((s) => selectedIds.has(s.id));

    const actions = (
        <>
            {tab === 'active' && selectedIds.size > 0 && (
                <Button variant="secondary" onClick={() => setTransferOpen(true)}>
                    {t('Pindah halaqah (')}{selectedIds.size})
                </Button>
            )}
            <Button
                variant="primary"
                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                onClick={() => setAddOpen(true)}
            >
                {t('Tambah santri')}
            </Button>
        </>
    );

    return (
        <AppShell crumbs={[{ label: t('Halaqah') }, { label: t('Santri') }]}>
            <PageHeader
                title={t('Santri')}
                subtitle={t('{0} · {1} santri {2}', groupName, items.length, tab === 'active' ? t('aktif') : t('sudah keluar'))}
                actions={!phone ? actions : tab === 'active' && items.length > 0 ? (
                    <Button variant="ghost" onClick={togglePicking}>{picking ? t('Batal') : t('Pilih')}</Button>
                ) : undefined}
            />

            <div className="toolbar">
                <SegmentedControl
                    ariaLabel={t('Status santri')}
                    value={tab}
                    onChange={setTab}
                    options={[
                        { value: 'active', label: t('Aktif') },
                        { value: 'archived', label: t('Sudah keluar') },
                    ]}
                />
                <div style={{ width: 280, maxWidth: '100%' }}>
                    <TextInput
                        ref={searchRef}
                        size="sm"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('Cari nama, kode, atau wali')}
                        icon={<Search size={16} strokeWidth={1.75} aria-hidden="true" />}
                        aria-label={t('Cari santri')}
                    />
                </div>
            </div>

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={8} label={t('Memuat daftar santri…')} />
                </section>
            )}

            {error && !loading && (
                <ErrorState
                    title={t('Daftar santri gagal dimuat')}
                    message={error}
                    onRetry={() => void loadStudents()}
                />
            )}

            {!loading && !error && items.length === 0 && (
                <EmptyState
                    icon={<Users size={20} strokeWidth={1.75} />}
                    title={query ? t('Tidak ada santri yang cocok') : tab === 'active' ? t('{0} belum punya santri', groupName) : t('Belum ada santri yang keluar')}
                    description={query ? t('Coba kata kunci nama, kode, atau wali yang berbeda.') : t('Tambahkan santri agar bisa mencatat setoran harian.')}
                    action={tab === 'active' && !query ? (
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => setAddOpen(true)}
                        >
                            {t('Tambah santri')}
                        </Button>
                    ) : undefined}
                />
            )}

            {!loading && !error && items.length > 0 && (
                <section className="card card-flush">
                    <div className="table-wrap">
                        <table className="data-table is-cards is-students">
                            <thead>
                                <tr>
                                    {showChecks && (
                                        <th style={{ width: 38 }}>
                                            <input
                                                type="checkbox"
                                                aria-label={t('Pilih semua santri')}
                                                checked={selectedIds.size > 0 && selectedIds.size === items.length}
                                                onChange={toggleAll}
                                                style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                                            />
                                        </th>
                                    )}
                                    <th className="col-right" style={{ width: 42 }}>{t('No')}</th>
                                    <th>{t('Nama santri')}</th>
                                    <th style={{ width: 88 }}>{t('Kode')}</th>
                                    <th style={{ width: 160 }}>{t('Halaqah')}</th>
                                    <th style={{ width: 180 }}>{t('Wali santri')}</th>
                                    <th style={{ width: 140 }}>{t('Hafalan 30 juz')}</th>
                                    <th className="col-right" style={{ width: 96 }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((s, idx) => (
                                    <tr key={s.id} className={selectedIds.has(s.id) ? 'is-selected' : undefined}>
                                        {showChecks && (
                                            <td>
                                                <input
                                                    type="checkbox"
                                                    aria-label={t('Pilih {0}', s.name)}
                                                    checked={selectedIds.has(s.id)}
                                                    onChange={() => toggleSelect(s.id)}
                                                    style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                                                />
                                            </td>
                                        )}
                                        <td className="col-right col-muted tnum phone-hide">{idx + 1}</td>
                                        <td className="col-name">
                                            <Link
                                                to={`/students/${s.id}`}
                                                style={{ color: 'inherit', textDecoration: 'none' }}
                                            >
                                                {s.name}
                                            </Link>
                                        </td>
                                        <td className="col-muted tnum">{s.code}</td>
                                        <td>{s.groups.map((g) => g.name).join(', ') || '—'}</td>
                                        <td className="phone-hide">{s.guardianName || '—'}</td>
                                        <td>
                                            <JuzStrip juzMap={s.juzMap} size="mini" />
                                        </td>
                                        <td className="col-right">
                                            <Link to={`/students/${s.id}`} className="btn-link">
                                                {t('Profil')}
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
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
                                {loadingMore ? t('Memuat…') : t('Muat lebih banyak')}
                            </Button>
                        </div>
                    )}
                </section>
            )}

            {phone && <div className="phone-actions">{actions}</div>}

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
