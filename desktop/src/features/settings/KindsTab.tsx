import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, RotateCcw } from 'lucide-react';
import {
    activity_type_create,
    activity_type_update,
    activity_types_list,
    fluency_level_create,
    fluency_level_update,
    fluency_levels_list,
    fluency_levels_reorder,
} from '../../api/client';
import type { ActivityType, FluencyLevel } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { SettingsLayout } from './SettingsLayout';
import {
    Button,
    Card,
    Checkbox,
    Dialog,
    ErrorState,
    Field,
    IconButton,
    InfoBanner,
    SkeletonRows,
    TextInput,
} from '../../components/ui';
import { describeApiError } from '../../lib/errors';

export function KindsSettingsTab() {
    const { refreshFluency } = useApp();
    const [activities, setActivities] = useState<ActivityType[]>([]);
    const [fluencies, setFluencies] = useState<FluencyLevel[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [actDialog, setActDialog] = useState<ActivityType | 'new' | null>(null);
    const [actName, setActName] = useState('');
    const [actCounts, setActCounts] = useState(true);

    const [flDialog, setFlDialog] = useState<FluencyLevel | 'new' | null>(null);
    const [flName, setFlName] = useState('');
    const [flRepeat, setFlRepeat] = useState(false);

    const [busy, setBusy] = useState(false);
    const [dialogErr, setDialogErr] = useState<string | null>(null);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [ac, fl] = await Promise.all([
                activity_types_list({ includeArchived: false }),
                fluency_levels_list(),
            ]);
            setActivities(ac);
            setFluencies(fl.filter((x) => !x.archived).sort((a, b) => a.sortOrder - b.sortOrder));
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadAll();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadAll]);

    const handleMoveFluency = async (idx: number, delta: number) => {
        const targetIdx = idx + delta;
        if (targetIdx < 0 || targetIdx >= fluencies.length) return;
        const copy = [...fluencies];
        const [moved] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, moved);
        setFluencies(copy);
        try {
            await fluency_levels_reorder({ ids: copy.map((f) => f.id) });
            await refreshFluency();
        } catch (err) {
            setError(describeApiError(err).message);
            void loadAll();
        }
    };

    const handleSaveActivity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!actName.trim()) {
            setDialogErr('Nama jenis kegiatan wajib diisi.');
            return;
        }
        setBusy(true);
        setDialogErr(null);
        try {
            if (actDialog === 'new') {
                await activity_type_create({ name: actName.trim(), countsTowardProgress: actCounts });
            } else if (actDialog) {
                await activity_type_update({ id: actDialog.id, name: actName.trim(), countsTowardProgress: actCounts });
            }
            setActDialog(null);
            await loadAll();
        } catch (err) {
            setDialogErr(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    const handleSaveFluency = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!flName.trim()) {
            setDialogErr('Nama tingkat kelancaran wajib diisi.');
            return;
        }
        setBusy(true);
        setDialogErr(null);
        try {
            if (flDialog === 'new') {
                await fluency_level_create({ name: flName.trim(), needsRepeat: flRepeat });
            } else if (flDialog) {
                await fluency_level_update({ id: flDialog.id, name: flName.trim(), needsRepeat: flRepeat });
            }
            setFlDialog(null);
            await refreshFluency();
            await loadAll();
        } catch (err) {
            setDialogErr(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <SettingsLayout active="kinds">
            {loading && (
                <section className="card card-flush">
                    <SkeletonRows count={5} label="Memuat pengaturan setoran dan kelancaran…" />
                </section>
            )}
            {error && !loading && (
                <ErrorState title="Data gagal dimuat" message={error} onRetry={() => void loadAll()} />
            )}
            {!loading && !error && (
                <div className="form-grid-2" style={{ alignItems: 'start', gap: 16 }}>
                    <Card title="Tingkat kelancaran">
                        <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            Pilihan Kelancaran di formulir setoran. Tombol 1–3 mengikuti urutan ini.
                        </p>
                        <div>
                            {fluencies.map((fl, idx) => (
                                <div
                                    key={fl.id}
                                    className="row-inline"
                                    style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}
                                >
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                        <div style={{ fontSize: 14, fontWeight: 500 }}>{fl.name}</div>
                                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                            {idx < 3 ? `tombol ${idx + 1}` : 'tanpa pintasan'}
                                            {fl.needsRepeat ? ' · setoran ditandai perlu diulang' : ''}
                                        </div>
                                    </div>
                                    {fl.needsRepeat && (
                                        <span className="row-inline" style={{ gap: 4, fontSize: 12, fontWeight: 500, color: 'var(--accent-attention)' }}>
                                            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                                            diulang
                                        </span>
                                    )}
                                    <IconButton label="Naikkan urutan" disabled={idx === 0} onClick={() => void handleMoveFluency(idx, -1)}>
                                        <ArrowUp size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                    <IconButton label="Turunkan urutan" disabled={idx === fluencies.length - 1} onClick={() => void handleMoveFluency(idx, 1)}>
                                        <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                    <IconButton
                                        label={`Ubah ${fl.name}`}
                                        onClick={() => {
                                            setFlDialog(fl);
                                            setFlName(fl.name);
                                            setFlRepeat(fl.needsRepeat);
                                            setDialogErr(null);
                                        }}
                                    >
                                        <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                </div>
                            ))}
                        </div>
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => {
                                setFlDialog('new');
                                setFlName('');
                                setFlRepeat(false);
                                setDialogErr(null);
                            }}
                        >
                            Tambah tingkat
                        </Button>
                    </Card>

                    <Card title="Jenis kegiatan penilaian">
                        <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            Jenis kegiatan di penilaian. Hanya yang dihitung yang menambah hafalan santri.
                        </p>
                        <div>
                            {activities.map((a) => (
                                <div
                                    key={a.id}
                                    className="row-inline"
                                    style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}
                                >
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                        <div style={{ fontSize: 14, fontWeight: 500 }}>{a.name}</div>
                                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                            {a.countsTowardProgress ? 'dihitung sebagai hafalan' : 'tidak menambah hafalan'}
                                        </div>
                                    </div>
                                    {a.countsTowardProgress && (
                                        <span className="row-inline" style={{ gap: 4, fontSize: 12, fontWeight: 500, color: 'var(--success)' }}>
                                            <Check size={14} strokeWidth={2} aria-hidden="true" />
                                            dihitung
                                        </span>
                                    )}
                                    <IconButton
                                        label={`Ubah ${a.name}`}
                                        onClick={() => {
                                            setActDialog(a);
                                            setActName(a.name);
                                            setActCounts(a.countsTowardProgress);
                                            setDialogErr(null);
                                        }}
                                    >
                                        <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                </div>
                            ))}
                        </div>
                        <Button
                            variant="secondary"
                            icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() => {
                                setActDialog('new');
                                setActName('');
                                setActCounts(true);
                                setDialogErr(null);
                            }}
                        >
                            Tambah jenis kegiatan
                        </Button>
                    </Card>
                </div>
            )}

            <Dialog
                open={flDialog !== null}
                onClose={() => setFlDialog(null)}
                closeDisabled={busy}
                title={flDialog === 'new' ? 'Tambah tingkat kelancaran' : 'Ubah tingkat kelancaran'}
                maxWidth={400}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setFlDialog(null)} disabled={busy}>Batal</Button>
                        <Button type="submit" form="fl-form" variant="primary" disabled={busy}>Simpan</Button>
                    </>
                }
            >
                <form id="fl-form" className="stack-md" onSubmit={(e) => void handleSaveFluency(e)}>
                    {dialogErr && <InfoBanner tone="error">{dialogErr}</InfoBanner>}
                    <Field label="Nama" htmlFor="fl-name">
                        <TextInput id="fl-name" value={flName} onChange={(e) => setFlName(e.target.value)} />
                    </Field>
                    <Checkbox label="Tandai sebagai perlu diulang" checked={flRepeat} onChange={setFlRepeat} />
                </form>
            </Dialog>

            <Dialog
                open={actDialog !== null}
                onClose={() => setActDialog(null)}
                closeDisabled={busy}
                title={actDialog === 'new' ? 'Tambah jenis kegiatan' : 'Ubah jenis kegiatan'}
                maxWidth={400}
                actions={
                    <>
                        <Button variant="ghost" onClick={() => setActDialog(null)} disabled={busy}>Batal</Button>
                        <Button type="submit" form="act-form" variant="primary" disabled={busy}>Simpan</Button>
                    </>
                }
            >
                <form id="act-form" className="stack-md" onSubmit={(e) => void handleSaveActivity(e)}>
                    {dialogErr && <InfoBanner tone="error">{dialogErr}</InfoBanner>}
                    <Field label="Nama" htmlFor="act-name">
                        <TextInput id="act-name" value={actName} onChange={(e) => setActName(e.target.value)} />
                    </Field>
                    <Checkbox label="Dihitung menambah progres hafalan" checked={actCounts} onChange={setActCounts} />
                </form>
            </Dialog>
        </SettingsLayout>
    );
}
