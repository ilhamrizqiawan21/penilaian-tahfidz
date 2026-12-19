import { useCallback, useEffect, useState } from 'react';
import { Plus, Route as RouteIcon } from 'lucide-react';
import {
    enrollment_end,
    program_archive,
    program_create,
    program_enroll,
    program_get,
    program_version_clone,
    program_version_publish,
    program_version_update,
    programs_list,
    students_list,
} from '../../api/client';
import type { AyahRange, Program, ProgramDetail, ProgramVersion, Student } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Checkbox,
    Dialog,
    EmptyState,
    ErrorState,
    Field,
    InfoBanner,
    Select,
    SkeletonRows,
    Textarea,
    TextInput,
} from '../../components/ui';
import { describeApiError, errorText } from '../../lib/errors';
import { formatApproxPages, formatDate, makeAyahKey, parseAyahKey } from '../../lib/format';

type RangeDraft = { startSurah: number; startAyah: string; endSurah: number; endAyah: string };

export function ProgramsPage() {
    const { surahs, dataVersion } = useApp();
    const [programs, setPrograms] = useState<Program[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [detail, setDetail] = useState<ProgramDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [editorOpen, setEditorOpen] = useState(false);
    const [editingVersion, setEditingVersion] = useState<ProgramVersion | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [startDate, setStartDate] = useState('');
    const [targetDate, setTargetDate] = useState('');
    const [ranges, setRanges] = useState<RangeDraft[]>([{ startSurah: 78, startAyah: '1', endSurah: 78, endAyah: '40' }]);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const [enrollOpen, setEnrollOpen] = useState(false);
    const [allStudents, setAllStudents] = useState<Student[]>([]);
    const [enrollIds, setEnrollIds] = useState<Set<string>>(new Set());

    const loadPrograms = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await programs_list({ includeArchived: false });
            setPrograms(list);
            setSelectedId((curr) => (curr && list.some((p) => p.id === curr) ? curr : list[0]?.id ?? ''));
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, []);

    const loadDetail = useCallback(async (id: string) => {
        if (!id) {
            setDetail(null);
            return;
        }
        try {
            const d = await program_get({ id });
            setDetail(d);
        } catch (err) {
            setError(describeApiError(err).message);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadPrograms();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadPrograms, dataVersion]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadDetail(selectedId);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [selectedId, loadDetail]);

    // Versi diurutkan dari yang terbaru. Draf (paling banyak satu) ditampilkan lebih dulu agar bisa diperiksa
    // dan diterbitkan; peserta selalu didaftarkan ke versi terbit terakhir.
    const publishedVersion = detail?.versions.find((v) => v.status === 'published') ?? null;
    const draftVersion = detail?.versions.find((v) => v.status === 'draft') ?? null;
    const currentVersion = draftVersion ?? publishedVersion ?? detail?.versions[0] ?? null;

    const openCreate = () => {
        setEditingVersion(null);
        setName('');
        setDescription('');
        setStartDate('');
        setTargetDate('');
        setRanges([{ startSurah: 78, startAyah: '1', endSurah: 78, endAyah: '40' }]);
        setFormError(null);
        setEditorOpen(true);
    };

    const openEdit = (v: ProgramVersion) => {
        setEditingVersion(v);
        setName(v.name);
        setDescription(v.description ?? '');
        setStartDate(v.startDate ?? '');
        setTargetDate(v.targetDate ?? '');
        setRanges(
            v.ranges.length > 0
                ? v.ranges.map((r) => {
                    const ps = parseAyahKey(r.start);
                    const pe = parseAyahKey(r.end);
                    return {
                        startSurah: ps?.surah ?? 78,
                        startAyah: String(ps?.ayah ?? 1),
                        endSurah: pe?.surah ?? 78,
                        endAyah: String(pe?.ayah ?? 1),
                    };
                })
                : [{ startSurah: 78, startAyah: '1', endSurah: 78, endAyah: '40' }],
        );
        setFormError(null);
        setEditorOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            setFormError('Nama kurikulum wajib diisi.');
            return;
        }
        const ayahRanges: AyahRange[] = ranges.map((r) => ({
            start: makeAyahKey(r.startSurah, Math.max(1, Number(r.startAyah) || 1)),
            end: makeAyahKey(r.endSurah, Math.max(1, Number(r.endAyah) || 1)),
        }));
        setBusy(true);
        setFormError(null);
        try {
            if (!editingVersion) {
                const created = await program_create({
                    name: name.trim(),
                    description: description.trim() || null,
                    startDate: startDate || null,
                    targetDate: targetDate || null,
                    ranges: ayahRanges,
                });
                setSelectedId(created.id);
            } else if (detail) {
                let targetVer = editingVersion;
                if (editingVersion.status !== 'draft') {
                    targetVer = await program_version_clone({
                        programId: detail.id,
                        fromVersionId: editingVersion.id,
                    });
                }
                await program_version_update({
                    programId: detail.id,
                    versionId: targetVer.id,
                    name: name.trim(),
                    description: description.trim() || null,
                    startDate: startDate || null,
                    targetDate: targetDate || null,
                    ranges: ayahRanges,
                });
            }
            setEditorOpen(false);
            await loadPrograms();
            if (selectedId) await loadDetail(selectedId);
        } catch (err) {
            setFormError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const handlePublish = async (v: ProgramVersion) => {
        if (!detail) return;
        setBusy(true);
        setActionError(null);
        try {
            await program_version_publish({ programId: detail.id, versionId: v.id });
            await loadPrograms();
            await loadDetail(detail.id);
        } catch (err) {
            setActionError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const openEnroll = async () => {
        setEnrollIds(new Set());
        setFormError(null);
        setEnrollOpen(true);
        try {
            const res = await students_list({ includeArchived: false, limit: 200 });
            setAllStudents(res.items);
        } catch (err) {
            setFormError(errorText(err));
        }
    };

    const handleEnroll = async () => {
        if (!detail || !publishedVersion || enrollIds.size === 0) return;
        setBusy(true);
        setFormError(null);
        try {
            await program_enroll({
                programId: detail.id,
                versionId: publishedVersion.id,
                studentIds: [...enrollIds],
            });
            setEnrollOpen(false);
            await loadDetail(detail.id);
            await loadPrograms();
        } catch (err) {
            setFormError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const handleArchive = async () => {
        if (!detail) return;
        setBusy(true);
        setActionError(null);
        try {
            await program_archive({ id: detail.id });
            await loadPrograms();
        } catch (err) {
            setActionError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AppShell crumbs={[{ label: 'Persiapan' }, { label: 'Kurikulum hafalan' }]} showGroupPicker={false}>
            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={5} label="Memuat kurikulum hafalan…" />
                </section>
            )}
            {error && !loading && (
                <ErrorState title="Kurikulum hafalan gagal dimuat" message={error} onRetry={() => void loadPrograms()} />
            )}

            {!loading && !error && (
                <div className="split-master" style={{ flex: 1 }}>
                    <Card title="Kurikulum hafalan" className="stack-sm">
                        <div className="stack-sm" style={{ gap: 2 }}>
                            {programs.map((p) => {
                                const latest = p.versions[0];
                                return (
                                    <button
                                        key={p.id}
                                        type="button"
                                        className={p.id === selectedId ? 'side-list-item is-active' : 'side-list-item'}
                                        onClick={() => {
                                            setActionError(null);
                                            setSelectedId(p.id);
                                        }}
                                    >
                                        <div>
                                            <div className="side-list-item-title">{p.name}</div>
                                            <div className="side-list-item-meta tnum">
                                                {latest ? `versi ${latest.version} · ${latest.status === 'published' ? 'terbit' : 'draf'}` : 'draf'} · {p.activeEnrollments} santri
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                        <div style={{ marginTop: 12 }}>
                            <Button
                                variant="secondary"
                                fullWidth
                                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                onClick={openCreate}
                            >
                                Buat kurikulum baru
                            </Button>
                        </div>
                    </Card>

                    {!detail || !currentVersion ? (
                        <EmptyState
                            icon={<RouteIcon size={20} strokeWidth={1.75} />}
                            title="Belum ada kurikulum hafalan"
                            description="Buat kurikulum untuk menyusun urutan target rentang ayat bagi santri."
                            action={
                                <Button
                                    variant="secondary"
                                    icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    onClick={openCreate}
                                >
                                    Buat kurikulum baru
                                </Button>
                            }
                        />
                    ) : (
                        <Card
                            title={`${detail.name} · versi ${currentVersion.version}${currentVersion.status === 'draft' ? ' (draf)' : ''}`}
                            right={
                                <div className="row-inline" style={{ gap: 6 }}>
                                    <Button variant="ghost" size="sm" onClick={() => void handleArchive()} disabled={busy}>
                                        Arsipkan
                                    </Button>
                                    {publishedVersion && (
                                        <Button variant="ghost" size="sm" onClick={() => void openEnroll()}>
                                            Atur peserta
                                        </Button>
                                    )}
                                    {draftVersion && (
                                        <Button variant="primary" size="sm" onClick={() => void handlePublish(draftVersion)} disabled={busy}>
                                            Terbitkan versi {draftVersion.version}
                                        </Button>
                                    )}
                                    <Button variant="secondary" size="sm" onClick={() => openEdit(currentVersion)}>
                                        Ubah urutan
                                    </Button>
                                </div>
                            }
                        >
                            {actionError && <InfoBanner tone="error">{actionError}</InfoBanner>}
                            {currentVersion.description && (
                                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{currentVersion.description}</p>
                            )}
                            <InfoBanner>
                                {draftVersion && publishedVersion
                                    ? `Versi ${draftVersion.version} masih draf dan belum dipakai. Peserta saat ini memakai versi ${publishedVersion.version} (terbit ${formatDate(publishedVersion.publishedAt)}). Terbitkan versi ${draftVersion.version} bila urutannya sudah benar.`
                                    : draftVersion
                                        ? `Versi ${draftVersion.version} masih berupa draf. Terbitkan agar santri dapat didaftarkan.`
                                        : `Versi ${currentVersion.version} terbit ${formatDate(currentVersion.publishedAt)}. Mengubah urutan akan membuat versi baru; peserta tetap di versi lama sampai dipindahkan.`}
                            </InfoBanner>

                            <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th className="col-right" style={{ width: 58 }}>Urutan</th>
                                            <th>Rentang hafalan</th>
                                            <th className="col-right" style={{ width: 90 }}>Ayat</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {currentVersion.ranges.map((r, i) => {
                                            const ps = parseAyahKey(r.start);
                                            const pe = parseAyahKey(r.end);
                                            const sName = surahs.find((s) => s.number === ps?.surah)?.nameLocal ?? r.start;
                                            const eName = surahs.find((s) => s.number === pe?.surah)?.nameLocal ?? r.end;
                                            const label = ps?.surah === pe?.surah
                                                ? `${sName} ${ps?.ayah}–${pe?.ayah}`
                                                : `${sName} ${ps?.ayah} – ${eName} ${pe?.ayah}`;
                                            return (
                                                <tr key={`${r.start}-${r.end}-${i}`}>
                                                    <td className="col-right col-muted tnum">{i + 1}</td>
                                                    <td className="col-name tnum">{label}</td>
                                                    <td className="col-right tnum">
                                                        {currentVersion.rangeAyahCounts[i] ?? '—'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        <tr className="is-summary">
                                            <td />
                                            <td>Jumlah</td>
                                            <td className="col-right tnum">
                                                {currentVersion.summary.ayahCount} ayat ({formatApproxPages(currentVersion.summary.pageCount)})
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            {detail.enrollments.filter((e) => !e.endedAt).length > 0 && (
                                <div className="stack-sm" style={{ marginTop: 8 }}>
                                    <h3 style={{ fontSize: 14, fontWeight: 600 }}>Peserta aktif</h3>
                                    {detail.enrollments.filter((e) => !e.endedAt).map((en) => (
                                        <div key={en.id} className="row-between" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                                            <span>{en.studentName} (versi {en.version})</span>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    enrollment_end({ enrollmentId: en.id })
                                                        .then(() => loadDetail(detail.id))
                                                        .catch((err) => setActionError(errorText(err)));
                                                }}
                                            >
                                                Akhiri
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    )}
                </div>
            )}

            <Dialog
                open={editorOpen}
                onClose={() => setEditorOpen(false)}
                closeDisabled={busy}
                title={editingVersion ? 'Ubah kurikulum hafalan' : 'Buat kurikulum baru'}
                maxWidth={540}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setEditorOpen(false)} disabled={busy}>Batal</Button>
                        <Button type="submit" form="program-form" variant="primary" disabled={busy}>
                            {busy ? 'Menyimpan…' : 'Simpan draf'}
                        </Button>
                    </>
                }
            >
                <form id="program-form" className="stack-md" onSubmit={(e) => void handleSave(e)}>
                    {formError && <InfoBanner tone="error">{formError}</InfoBanner>}
                    <Field label="Nama kurikulum" htmlFor="pr-name">
                        <TextInput id="pr-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Juz 30 untuk kelas 7" />
                    </Field>
                    <Field label="Keterangan" htmlFor="pr-desc">
                        <Textarea id="pr-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ringkasan target (boleh kosong)" />
                    </Field>
                    <div className="form-grid-2">
                        <Field label="Mulai" htmlFor="pr-start">
                            <TextInput id="pr-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                        </Field>
                        <Field label="Target selesai" htmlFor="pr-target">
                            <TextInput id="pr-target" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                        </Field>
                    </div>
                    <div className="stack-sm">
                        <div className="row-between">
                            <span style={{ fontSize: 13, fontWeight: 500 }}>Rentang ayat</span>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setRanges((prev) => [...prev, { startSurah: 78, startAyah: '1', endSurah: 78, endAyah: '10' }])}
                            >
                                + Tambah rentang
                            </Button>
                        </div>
                        {ranges.map((r, i) => (
                            <div key={i} className="stack-sm" style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 6 }}>
                                <div className="form-grid-2">
                                    <Select
                                        aria-label={`Surah mulai ${i + 1}`}
                                        controlSize="sm"
                                        value={r.startSurah}
                                        onChange={(e) => {
                                            const n = Number(e.target.value);
                                            setRanges((prev) => prev.map((x, idx) => (idx === i ? { ...x, startSurah: n, endSurah: n } : x)));
                                        }}
                                    >
                                        {surahs.map((s) => (
                                            <option key={s.number} value={s.number}>{s.number}. {s.nameLocal}</option>
                                        ))}
                                    </Select>
                                    <TextInput
                                        size="sm"
                                        aria-label={`Ayat mulai ${i + 1}`}
                                        value={r.startAyah}
                                        onChange={(e) => setRanges((prev) => prev.map((x, idx) => (idx === i ? { ...x, startAyah: e.target.value.replace(/\D/g, '') } : x)))}
                                        placeholder="Ayat mulai"
                                    />
                                </div>
                                <div className="form-grid-2">
                                    <Select
                                        aria-label={`Surah selesai ${i + 1}`}
                                        controlSize="sm"
                                        value={r.endSurah}
                                        onChange={(e) => {
                                            const n = Number(e.target.value);
                                            setRanges((prev) => prev.map((x, idx) => (idx === i ? { ...x, endSurah: n } : x)));
                                        }}
                                    >
                                        {surahs.map((s) => (
                                            <option key={s.number} value={s.number}>{s.number}. {s.nameLocal}</option>
                                        ))}
                                    </Select>
                                    <div className="row-inline" style={{ gap: 6 }}>
                                        <TextInput
                                            size="sm"
                                            aria-label={`Ayat selesai ${i + 1}`}
                                            value={r.endAyah}
                                            onChange={(e) => setRanges((prev) => prev.map((x, idx) => (idx === i ? { ...x, endAyah: e.target.value.replace(/\D/g, '') } : x)))}
                                            placeholder="Ayat selesai"
                                        />
                                        {ranges.length > 1 && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setRanges((prev) => prev.filter((_, idx) => idx !== i))}
                                            >
                                                Hapus
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </form>
            </Dialog>

            <Dialog
                open={enrollOpen}
                onClose={() => setEnrollOpen(false)}
                closeDisabled={busy}
                title="Daftarkan santri ke kurikulum"
                maxWidth={440}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setEnrollOpen(false)} disabled={busy}>Batal</Button>
                        <Button variant="primary" disabled={busy || enrollIds.size === 0} onClick={() => void handleEnroll()}>
                            {busy ? 'Mendaftarkan…' : `Daftarkan (${enrollIds.size})`}
                        </Button>
                    </>
                }
            >
                {formError && <InfoBanner tone="error">{formError}</InfoBanner>}
                <div className="stack-sm" style={{ maxHeight: 280, overflowY: 'auto' }}>
                    {allStudents.map((s) => (
                        <Checkbox
                            key={s.id}
                            label={`${s.name} (${s.code})`}
                            checked={enrollIds.has(s.id)}
                            onChange={(checked) => {
                                setEnrollIds((prev) => {
                                    const next = new Set(prev);
                                    if (checked) next.add(s.id);
                                    else next.delete(s.id);
                                    return next;
                                });
                            }}
                        />
                    ))}
                </div>
            </Dialog>
        </AppShell>
    );
}
