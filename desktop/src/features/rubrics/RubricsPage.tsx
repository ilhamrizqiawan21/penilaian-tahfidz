import { useCallback, useEffect, useState } from 'react';
import { Check, ListChecks, Plus } from 'lucide-react';
import {
    rubric_create,
    rubric_get,
    rubric_version_clone,
    rubric_version_publish,
    rubric_version_update,
    rubrics_list,
} from '../../api/client';
import type { Rubric, RubricDraftInput, RubricSummary, RubricVersion } from '../../api/types';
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
    PageHeader,
    SegmentedControl,
    Select,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { describeApiError, errorText } from '../../lib/errors';
import { formatDate, formatDecimal } from '../../lib/format';

export function RubricsPage() {
    const { dataVersion } = useApp();
    const [list, setList] = useState<RubricSummary[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [detail, setDetail] = useState<Rubric | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [createOpen, setCreateOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [preset, setPreset] = useState<'tahfidz_basic' | 'blank'>('tahfidz_basic');

    const [editOpen, setEditOpen] = useState(false);
    const [draftVersionId, setDraftVersionId] = useState('');
    const [draft, setDraft] = useState<RubricDraftInput | null>(null);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const loadList = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await rubrics_list({ includeArchived: false });
            setList(res);
            setSelectedId((curr) => (curr && res.some((r) => r.id === curr) ? curr : res[0]?.id ?? ''));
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
            const r = await rubric_get({ id });
            setDetail(r);
        } catch (err) {
            setError(describeApiError(err).message);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadList();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadList, dataVersion]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadDetail(selectedId);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [selectedId, loadDetail]);

    const currentVersion: RubricVersion | null = detail?.versions.find((v) => v.status === 'published')
        ?? detail?.versions.find((v) => v.status === 'draft')
        ?? detail?.versions[0]
        ?? null;

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) {
            setFormError('Nama kriteria nilai wajib diisi.');
            return;
        }
        setBusy(true);
        setFormError(null);
        try {
            const created = await rubric_create({ name: newName.trim(), preset });
            setCreateOpen(false);
            setNewName('');
            setSelectedId(created.id);
            await loadList();
        } catch (err) {
            setFormError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const openEditor = async (v: RubricVersion) => {
        if (!detail) return;
        setActionError(null);
        setFormError(null);
        try {
            let targetVer = v;
            if (v.status !== 'draft') {
                targetVer = await rubric_version_clone({ rubricId: detail.id, fromVersionId: v.id });
                await loadDetail(detail.id);
            }
            setDraftVersionId(targetVer.id);
            setDraft({
                name: targetVer.name,
                passThreshold: targetVer.passThreshold,
                criteria: targetVer.criteria,
                bands: targetVer.bands,
            });
            setEditOpen(true);
        } catch (err) {
            setActionError(errorText(err));
        }
    };

    const handleSaveDraft = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!detail || !draft || !draftVersionId) return;
        setBusy(true);
        setFormError(null);
        try {
            await rubric_version_update({
                rubricId: detail.id,
                versionId: draftVersionId,
                draft,
            });
            setEditOpen(false);
            await loadDetail(detail.id);
            await loadList();
        } catch (err) {
            setFormError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const handlePublish = async (v: RubricVersion) => {
        if (!detail) return;
        setBusy(true);
        setActionError(null);
        try {
            await rubric_version_publish({ rubricId: detail.id, versionId: v.id });
            await loadDetail(detail.id);
            await loadList();
        } catch (err) {
            setActionError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const totalWeight = currentVersion?.criteria.reduce((sum, c) => sum + Number(c.weight), 0) ?? 0;
    const weightOk = Math.abs(totalWeight - 100) < 0.001;
    const deductionCriteria = currentVersion?.criteria.filter((c) => c.method === 'deduction') ?? [];

    return (
        <AppShell crumbs={[{ label: 'Persiapan' }, { label: 'Kriteria nilai' }]} showGroupPicker={false}>
            <PageHeader
                title="Kriteria nilai"
                subtitle="Cara menghitung nilai penilaian hafalan. Dipakai di layar Penilaian."
            />

            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={5} label="Memuat kriteria nilai…" />
                </section>
            )}
            {error && !loading && (
                <ErrorState title="Kriteria nilai gagal dimuat" message={error} onRetry={() => void loadList()} />
            )}

            {!loading && !error && (
                <div className="split-master" style={{ flex: 1 }}>
                    <Card title="Kriteria nilai" className="stack-sm">
                        <div className="stack-sm" style={{ gap: 2 }}>
                            {list.map((r) => (
                                <button
                                    key={r.id}
                                    type="button"
                                    className={r.id === selectedId ? 'side-list-item is-active' : 'side-list-item'}
                                    onClick={() => {
                                        setActionError(null);
                                        setSelectedId(r.id);
                                    }}
                                >
                                    <div>
                                        <div className="side-list-item-title">{r.name}</div>
                                        <div className="side-list-item-meta tnum">
                                            versi {r.latestVersion} · {r.latestStatus === 'published' ? 'terbit' : 'draf'}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                        <div style={{ marginTop: 12 }}>
                            <Button
                                variant="secondary"
                                fullWidth
                                icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                onClick={() => {
                                    setFormError(null);
                                    setCreateOpen(true);
                                }}
                            >
                                Buat kriteria baru
                            </Button>
                        </div>
                    </Card>

                    {!detail || !currentVersion ? (
                        <EmptyState
                            icon={<ListChecks size={20} strokeWidth={1.75} />}
                            title="Belum ada kriteria nilai"
                            description="Buat kriteria nilai awal untuk mulai menilai ujian atau tasmi’."
                            action={
                                <Button
                                    variant="secondary"
                                    icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                                    onClick={() => setCreateOpen(true)}
                                >
                                    Buat kriteria baru
                                </Button>
                            }
                        />
                    ) : (
                        <Card
                            title={`${detail.name} · versi ${currentVersion.version}`}
                            right={
                                <div className="row-inline" style={{ gap: 8 }}>
                                    {currentVersion.status === 'draft' && (
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            disabled={busy}
                                            onClick={() => void handlePublish(currentVersion)}
                                        >
                                            Terbitkan versi {currentVersion.version}
                                        </Button>
                                    )}
                                    <Button variant="secondary" size="sm" onClick={() => void openEditor(currentVersion)} disabled={busy}>
                                        Ubah kriteria
                                    </Button>
                                </div>
                            }
                        >
                            {actionError && <InfoBanner tone="error">{actionError}</InfoBanner>}
                            <InfoBanner>
                                {currentVersion.status === 'published'
                                    ? `Versi ${currentVersion.version} terbit ${formatDate(currentVersion.publishedAt)}. Mengubah kriteria membuat versi baru; nilai yang sudah selesai tetap memakai versi lama.`
                                    : `Versi ${currentVersion.version} masih berupa draf. Pastikan jumlah bobot = 100 sebelum diterbitkan.`}
                            </InfoBanner>

                            <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Kriteria</th>
                                            <th style={{ width: 210 }}>Cara menilai</th>
                                            <th className="col-right" style={{ width: 80 }}>Bobot</th>
                                            <th className="col-right" style={{ width: 96 }}>Nilai awal</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {currentVersion.criteria.map((c) => (
                                            <tr key={c.id}>
                                                <td className="col-name">{c.name}</td>
                                                <td>
                                                    {c.method === 'deduction'
                                                        ? 'dipotong tiap kesalahan'
                                                        : `diisi langsung ${formatDecimal(c.minScore, { trimZeros: true })}–${formatDecimal(c.maxScore, { trimZeros: true })}`}
                                                </td>
                                                <td className="col-right tnum">{formatDecimal(c.weight, { trimZeros: true })}</td>
                                                <td className="col-right tnum">
                                                    {c.method === 'deduction' ? formatDecimal(c.maxScore, { trimZeros: true }) : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="is-summary">
                                            <td>Jumlah bobot</td>
                                            <td />
                                            <td className="col-right tnum">
                                                <span
                                                    className="row-inline"
                                                    style={{
                                                        justifyContent: 'flex-end',
                                                        gap: 4,
                                                        color: weightOk ? 'var(--success)' : 'var(--destructive)',
                                                    }}
                                                >
                                                    {weightOk && <Check size={16} strokeWidth={2} aria-hidden="true" />}
                                                    {formatDecimal(totalWeight, { trimZeros: true })}
                                                </span>
                                            </td>
                                            <td />
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            <div className="form-grid-2" style={{ alignItems: 'start' }}>
                                {deductionCriteria.map((dc) => (
                                    <div key={dc.id} style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                        <table className="data-table">
                                            <thead>
                                                <tr>
                                                    <th>Potongan pada {dc.name}</th>
                                                    <th className="col-right" style={{ width: 70 }}>Poin</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {dc.rules.map((rule) => (
                                                    <tr key={rule.id}>
                                                        <td>{rule.name}</td>
                                                        <td className="col-right tnum" style={{ color: 'var(--accent-attention)', fontWeight: 600 }}>
                                                            −{formatDecimal(rule.deductionPoints, { trimZeros: true })}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ))}

                                <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Predikat</th>
                                                <th style={{ width: 130 }}>Rentang nilai</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {currentVersion.bands.map((b) => (
                                                <tr key={b.id}>
                                                    <td style={{ fontWeight: 500 }}>{b.label}</td>
                                                    <td className="tnum">
                                                        {formatDecimal(b.lowerBound, { trimZeros: true })} – {formatDecimal(b.upperBound, { trimZeros: true })}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            <p className="helper-footer tnum">
                                Batas lulus: {formatDecimal(currentVersion.passThreshold, { trimZeros: true })}. Nilai ditampilkan dua angka di belakang koma; kelulusan dihitung dari nilai sebelum dibulatkan.
                            </p>
                        </Card>
                    )}
                </div>
            )}

            <Dialog
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                closeDisabled={busy}
                title="Buat kriteria nilai baru"
                maxWidth={440}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={busy}>Batal</Button>
                        <Button type="submit" form="rubric-create-form" variant="primary" disabled={busy}>
                            {busy ? 'Membuat…' : 'Buat kriteria'}
                        </Button>
                    </>
                }
            >
                <form id="rubric-create-form" className="stack-md" onSubmit={(e) => void handleCreate(e)}>
                    {formError && <InfoBanner tone="error">{formError}</InfoBanner>}
                    <Field label="Nama kriteria nilai" htmlFor="rb-name">
                        <TextInput id="rb-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Mis. Tahfidz dasar" />
                    </Field>
                    <Field label="Titik awal">
                        <SegmentedControl
                            ariaLabel="Titik awal kriteria"
                            fullWidth
                            size="lg"
                            value={preset}
                            onChange={setPreset}
                            options={[
                                { value: 'tahfidz_basic', label: 'Rubrik awal (dapat diubah)' },
                                { value: 'blank', label: 'Kosong' },
                            ]}
                        />
                    </Field>
                </form>
            </Dialog>

            <Dialog
                open={editOpen}
                onClose={() => setEditOpen(false)}
                closeDisabled={busy}
                title="Ubah kriteria nilai (draf)"
                maxWidth={560}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setEditOpen(false)} disabled={busy}>Batal</Button>
                        <Button type="submit" form="rubric-edit-form" variant="primary" disabled={busy}>
                            {busy ? 'Menyimpan…' : 'Simpan draf'}
                        </Button>
                    </>
                }
            >
                {draft && (
                    <form id="rubric-edit-form" className="stack-md" onSubmit={(e) => void handleSaveDraft(e)}>
                        {formError && <InfoBanner tone="error">{formError}</InfoBanner>}
                        <div className="form-grid-2">
                            <Field label="Nama" htmlFor="rbe-name">
                                <TextInput id="rbe-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                            </Field>
                            <Field label="Batas lulus" htmlFor="rbe-pass">
                                <TextInput
                                    id="rbe-pass"
                                    className="tnum"
                                    value={draft.passThreshold}
                                    onChange={(e) => setDraft({ ...draft, passThreshold: e.target.value })}
                                />
                            </Field>
                        </div>
                        <div className="stack-sm">
                            <div className="row-between">
                                <span style={{ fontSize: 13, fontWeight: 500 }}>Daftar kriteria</span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                        setDraft({
                                            ...draft,
                                            criteria: [
                                                ...draft.criteria,
                                                {
                                                    id: `new:${Date.now()}`,
                                                    name: 'Kriteria baru',
                                                    description: null,
                                                    method: 'direct',
                                                    minScore: '0',
                                                    maxScore: '100',
                                                    weight: '0',
                                                    minPassNormalized: null,
                                                    rules: [],
                                                },
                                            ],
                                        })
                                    }
                                >
                                    + Tambah kriteria
                                </Button>
                            </div>
                            {draft.criteria.map((c, idx) => (
                                <div key={c.id} className="stack-sm" style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 6 }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 124px 72px', gap: 8 }}>
                                        <TextInput
                                            size="sm"
                                            value={c.name}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setDraft({
                                                    ...draft,
                                                    criteria: draft.criteria.map((x, i) => (i === idx ? { ...x, name: val } : x)),
                                                });
                                            }}
                                            aria-label={`Nama kriteria ${idx + 1}`}
                                        />
                                        <Select
                                            controlSize="sm"
                                            value={c.method}
                                            onChange={(e) => {
                                                const val = e.target.value as 'direct' | 'deduction';
                                                setDraft({
                                                    ...draft,
                                                    criteria: draft.criteria.map((x, i) => (i === idx ? { ...x, method: val } : x)),
                                                });
                                            }}
                                            aria-label={`Metode ${idx + 1}`}
                                        >
                                            <option value="direct">Langsung</option>
                                            <option value="deduction">Potongan</option>
                                        </Select>
                                        <TextInput
                                            size="sm"
                                            className="tnum"
                                            value={c.weight}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setDraft({
                                                    ...draft,
                                                    criteria: draft.criteria.map((x, i) => (i === idx ? { ...x, weight: val } : x)),
                                                });
                                            }}
                                            aria-label={`Bobot ${idx + 1}`}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </form>
                )}
            </Dialog>
        </AppShell>
    );
}
