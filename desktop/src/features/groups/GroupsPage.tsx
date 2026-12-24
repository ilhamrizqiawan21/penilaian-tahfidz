import { useCallback, useEffect, useState } from 'react';
import { Layers, Plus, UserPlus } from 'lucide-react';
import { group_archive, group_create, group_restore, group_update, groups_list } from '../../api/client';
import { loadAllStudents } from '../../api/allStudents';
import type { Group, Student } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Dialog,
    EmptyState,
    ErrorState,
    Field,
    InfoBanner,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { describeApiError, errorText } from '../../lib/errors';
import { TransferGroupDialog } from '../students/TransferGroupDialog';
import { StudentDialog } from '../students/StudentDialog';
import { t } from '../../i18n';

export function GroupsPage() {
    const { refreshGroups, dataVersion } = useApp();
    const [groups, setGroups] = useState<Group[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [members, setMembers] = useState<Student[]>([]);
    const [selectedStudents, setSelectedStudents] = useState<Set<string>>(new Set());

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [groupDialog, setGroupDialog] = useState<'create' | 'rename' | null>(null);
    const [groupNameInput, setGroupNameInput] = useState('');
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [transferOpen, setTransferOpen] = useState(false);
    const [addStudentOpen, setAddStudentOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dialogError, setDialogError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const loadGroups = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await groups_list({ includeArchived: true });
            setGroups(list);
            setSelectedId((curr) => {
                if (curr && list.some((g) => g.id === curr)) return curr;
                return list.find((g) => !g.archived)?.id ?? list[0]?.id ?? '';
            });
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, []);

    const loadMembers = useCallback(async () => {
        if (!selectedId) {
            setMembers([]);
            return;
        }
        try {
            setMembers(await loadAllStudents({ groupId: selectedId, includeArchived: false }));
            setSelectedStudents(new Set());
        } catch (err) {
            setError(describeApiError(err).message);
        }
    }, [selectedId]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadGroups();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadGroups, dataVersion]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadMembers();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadMembers]);

    const activeGroups = groups.filter((g) => !g.archived);
    const archivedGroups = groups.filter((g) => g.archived);
    const selectedGroup = groups.find((g) => g.id === selectedId);

    const handleSaveGroup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!groupNameInput.trim()) {
            setDialogError(t('Nama halaqah wajib diisi.'));
            return;
        }
        setBusy(true);
        setDialogError(null);
        try {
            if (groupDialog === 'create') {
                const created = await group_create({ name: groupNameInput.trim() });
                setSelectedId(created.id);
            } else if (groupDialog === 'rename' && selectedGroup) {
                await group_update({ id: selectedGroup.id, name: groupNameInput.trim() });
            }
            setGroupDialog(null);
            await refreshGroups();
            await loadGroups();
        } catch (err) {
            setDialogError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const handleArchiveGroup = async () => {
        if (!selectedGroup) return;
        setActionError(null);
        setBusy(true);
        try {
            await group_archive({ id: selectedGroup.id });
            await refreshGroups();
            await loadGroups();
            await loadMembers();
        } catch (err) {
            setActionError(errorText(err));
        } finally {
            setArchiveOpen(false);
            setBusy(false);
        }
    };

    const handleRestoreGroup = async (id: string) => {
        setActionError(null);
        setBusy(true);
        try {
            await group_restore({ id });
            await refreshGroups();
            await loadGroups();
        } catch (err) {
            setActionError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const toggleMember = (id: string) => {
        setSelectedStudents((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <AppShell crumbs={[{ label: t('Persiapan') }, { label: t('Kelompok halaqah') }]} showGroupPicker={false}>
            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={5} label={t('Memuat kelompok halaqah…')} />
                </section>
            )}
            {error && !loading && (
                <ErrorState title={t('Kelompok halaqah gagal dimuat')} message={error} onRetry={() => void loadGroups()} />
            )}

            {!loading && !error && (
                <div className="split-master" style={{ flex: 1 }}>
                    <Card title={t('Kelompok halaqah')} className="stack-sm">
                        <div className="stack-sm" style={{ gap: 2 }}>
                            {activeGroups.map((g) => (
                                <button
                                    key={g.id}
                                    type="button"
                                    className={g.id === selectedId ? 'side-list-item is-active' : 'side-list-item'}
                                    onClick={() => {
                                        setActionError(null);
                                        setSelectedId(g.id);
                                    }}
                                >
                                    <div>
                                        <div className="side-list-item-title">{g.name}</div>
                                        <div className="side-list-item-meta tnum">{g.memberCount} {t('santri')}</div>
                                    </div>
                                </button>
                            ))}
                        </div>

                        {archivedGroups.length > 0 && (
                            <div className="stack-sm" style={{ gap: 2, marginTop: 8 }}>
                                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)', padding: '0 8px' }}>
                                    {t('Diarsipkan')}
                                </span>
                                {archivedGroups.map((g) => (
                                    <button
                                        key={g.id}
                                        type="button"
                                        className={g.id === selectedId ? 'side-list-item is-active' : 'side-list-item'}
                                        onClick={() => {
                                        setActionError(null);
                                        setSelectedId(g.id);
                                    }}
                                    >
                                        <div>
                                            <div className="side-list-item-title">{g.name}</div>
                                            <div className="side-list-item-meta">{t('diarsipkan')}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}

                        <div style={{ marginTop: 12 }}>
                            <Button
                                variant="secondary"
                                fullWidth
                                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                onClick={() => {
                                    setGroupNameInput('');
                                    setDialogError(null);
                                    setGroupDialog('create');
                                }}
                            >
                                {t('Buat halaqah baru')}
                            </Button>
                        </div>
                    </Card>

                    {!selectedGroup ? (
                        <EmptyState
                            icon={<Layers size={20} strokeWidth={1.75} />}
                            title={t('Belum ada kelompok halaqah')}
                            description={t('Buat kelompok halaqah pertama untuk mengelompokkan santri.')}
                            action={
                                <Button
                                    variant="secondary"
                                    icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    onClick={() => {
                                        setGroupNameInput('');
                                        setDialogError(null);
                                        setGroupDialog('create');
                                    }}
                                >
                                    {t('Buat halaqah baru')}
                                </Button>
                            }
                        />
                    ) : (
                        <Card
                            title={t('{0} · {1} santri', selectedGroup.name, members.length)}
                            right={selectedGroup.archived ? (
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleRestoreGroup(selectedGroup.id)}
                                >
                                    {t('Pulihkan halaqah')}
                                </Button>
                            ) : (
                                <div className="row-inline" style={{ gap: 4 }}>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setGroupNameInput(selectedGroup.name);
                                            setDialogError(null);
                                            setGroupDialog('rename');
                                        }}
                                    >
                                        {t('Ganti nama')}
                                    </Button>
                                    <Button variant="ghost" size="sm" onClick={() => setArchiveOpen(true)}>
                                        {t('Arsipkan')}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        icon={<UserPlus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        onClick={() => setAddStudentOpen(true)}
                                    >
                                        {t('Tambah santri')}
                                    </Button>
                                </div>
                            )}
                        >
                            {actionError && <InfoBanner tone="error">{actionError}</InfoBanner>}
                            {selectedStudents.size > 0 && (
                                <div
                                    className="row-between"
                                    style={{
                                        padding: '8px 12px',
                                        borderRadius: 6,
                                        background: 'var(--tint-primary)',
                                    }}
                                >
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                                        {selectedStudents.size} {t('santri dipilih')}
                                    </span>
                                    <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
                                        {t('Pindahkan ke halaqah lain…')}
                                    </Button>
                                </div>
                            )}

                            {members.length === 0 ? (
                                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                                    {selectedGroup.archived
                                        ? t('Halaqah ini diarsipkan. Setelah dipulihkan, tambahkan kembali santrinya karena keanggotaan lama sudah ditutup.')
                                        : t('Belum ada santri aktif di kelompok ini.')}
                                </p>
                            ) : (
                                <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                    <table className="data-table is-cards is-members">
                                        <thead>
                                            <tr>
                                                <th style={{ width: 38 }}></th>
                                                <th>{t('Nama santri')}</th>
                                                <th style={{ width: 84 }}>{t('Kode')}</th>
                                                <th style={{ width: 160 }}>{t('Wali santri')}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {members.map((m) => (
                                                <tr key={m.id} className={selectedStudents.has(m.id) ? 'is-selected' : undefined}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            aria-label={t('Pilih {0}', m.name)}
                                                            checked={selectedStudents.has(m.id)}
                                                            onChange={() => toggleMember(m.id)}
                                                            style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                                                        />
                                                    </td>
                                                    <td className="col-name">{m.name}</td>
                                                    <td className="col-muted tnum">{m.code}</td>
                                                    <td>{m.guardianName || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    )}
                </div>
            )}

            <Dialog
                open={groupDialog !== null}
                onClose={() => setGroupDialog(null)}
                closeDisabled={busy}
                title={groupDialog === 'rename' ? t('Ganti nama halaqah') : t('Buat halaqah baru')}
                maxWidth={400}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setGroupDialog(null)} disabled={busy}>{t('Batal')}</Button>
                        <Button type="submit" form="group-form" variant="primary" disabled={busy}>
                            {busy ? t('Menyimpan…') : t('Simpan')}
                        </Button>
                    </>
                }
            >
                <form id="group-form" className="stack-md" onSubmit={(e) => void handleSaveGroup(e)}>
                    {dialogError && <InfoBanner tone="error">{dialogError}</InfoBanner>}
                    <Field label={t('Nama halaqah')} htmlFor="grp-name">
                        <TextInput
                            id="grp-name"
                            value={groupNameInput}
                            onChange={(e) => setGroupNameInput(e.target.value)}
                            placeholder={t('Mis. Halaqah 1')}
                        />
                    </Field>
                </form>
            </Dialog>

            <Dialog
                open={archiveOpen}
                onClose={() => setArchiveOpen(false)}
                closeDisabled={busy}
                title={t('Arsipkan {0}?', selectedGroup?.name ?? '')}
                maxWidth={400}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setArchiveOpen(false)} disabled={busy}>{t('Batal')}</Button>
                        <Button variant="destructive" onClick={() => void handleArchiveGroup()} disabled={busy}>
                            {busy ? t('Mengarsipkan…') : t('Arsipkan')}
                        </Button>
                    </>
                }
            >
                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    {t('Kelompok akan dipindahkan ke daftar diarsipkan dan semua santrinya dikeluarkan dari kelompok ini. Data santri dan riwayat setoran tetap tersimpan.')}
                </p>
            </Dialog>

            <TransferGroupDialog
                open={transferOpen}
                onClose={() => setTransferOpen(false)}
                students={members.filter((m) => selectedStudents.has(m.id))}
                groups={activeGroups}
                onDone={() => {
                    void loadMembers();
                    void loadGroups();
                    void refreshGroups();
                }}
            />

            <StudentDialog
                open={addStudentOpen}
                onClose={() => setAddStudentOpen(false)}
                groups={activeGroups}
                defaultGroupId={selectedId}
                suggestedCode={`MT-${String(members.length + 1).padStart(3, '0')}`}
                onSaved={() => {
                    void loadMembers();
                    void loadGroups();
                    void refreshGroups();
                }}
            />
        </AppShell>
    );
}
