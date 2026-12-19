import { useEffect, useState } from 'react';
import { recitation_target_end, recitation_target_set } from '../../api/client';
import type { RecitationTarget } from '../../api/types';
import { describeApiError } from '../../lib/errors';
import { formatDate, formatDecimal, localTodayISO } from '../../lib/format';
import { Button, Dialog, Field, InfoBanner, SegmentedControl, TextInput } from '../../components/ui';

export function TargetDialog({
    open,
    onClose,
    studentId,
    targets,
    onSaved,
}: {
    open: boolean;
    onClose: () => void;
    studentId: string;
    targets: RecitationTarget[];
    onSaved: () => void;
}) {
    const [kind, setKind] = useState<'ziyadah' | 'murajaah'>('ziyadah');
    const [unit, setUnit] = useState<'ayah' | 'page'>('ayah');
    const [amount, setAmount] = useState('25');
    const [period, setPeriod] = useState<'day' | 'week'>('week');
    const [effectiveFrom, setEffectiveFrom] = useState(() => localTodayISO());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setError(null);
            setEffectiveFrom(localTodayISO());
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open]);

    const openTargets = targets.filter((t) => !t.effectiveTo);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const normalized = amount.trim().replace(',', '.');
        if (!normalized || Number.isNaN(Number(normalized)) || Number(normalized) <= 0) {
            setError('Isi jumlah target lebih dari 0.');
            return;
        }
        setBusy(true);
        try {
            await recitation_target_set({
                studentId,
                kind,
                unit,
                amount: normalized,
                period,
                effectiveFrom,
            });
            onSaved();
            onClose();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    const handleEnd = async (id: string) => {
        setBusy(true);
        setError(null);
        try {
            await recitation_target_end({ id, effectiveTo: localTodayISO() });
            onSaved();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={busy}
            title="Atur target setoran"
            maxWidth={440}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>Tutup</Button>
                    <Button type="submit" form="target-dialog-form" variant="primary" disabled={busy}>
                        {busy ? 'Menyimpan…' : 'Simpan target'}
                    </Button>
                </>
            }
        >
            <form id="target-dialog-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                {openTargets.length > 0 && (
                    <div className="stack-sm">
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                            Target aktif saat ini
                        </span>
                        {openTargets.map((t) => (
                            <div
                                key={t.id}
                                className="row-between"
                                style={{ padding: '8px 10px', borderRadius: 6, background: 'var(--background)' }}
                            >
                                <span style={{ fontSize: 13 }} className="tnum">
                                    <strong>{t.kind === 'ziyadah' ? 'Ziyadah' : 'Murajaah'}</strong> ·{' '}
                                    {formatDecimal(t.amount, { trimZeros: true })} {t.unit === 'ayah' ? 'ayat' : 'hlm'}{' '}
                                    per {t.period === 'week' ? 'pekan' : 'hari'} (sejak {formatDate(t.effectiveFrom)})
                                </span>
                                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void handleEnd(t.id)}>
                                    Akhiri
                                </Button>
                            </div>
                        ))}
                    </div>
                )}

                <Field label="Jenis target">
                    <SegmentedControl
                        ariaLabel="Jenis target"
                        fullWidth
                        size="lg"
                        value={kind}
                        onChange={(k) => {
                            setKind(k);
                            setUnit(k === 'murajaah' ? 'page' : 'ayah');
                        }}
                        options={[
                            { value: 'ziyadah', label: 'Ziyadah' },
                            { value: 'murajaah', label: 'Murajaah' },
                        ]}
                    />
                </Field>
                <div className="form-grid-2">
                    <Field label="Jumlah" htmlFor="tgt-amount">
                        <TextInput
                            id="tgt-amount"
                            className="tnum"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            inputMode="decimal"
                        />
                    </Field>
                    <Field label="Satuan">
                        <SegmentedControl
                            ariaLabel="Satuan target"
                            fullWidth
                            size="lg"
                            value={unit}
                            onChange={setUnit}
                            options={[
                                { value: 'ayah', label: 'Ayat' },
                                { value: 'page', label: 'Halaman' },
                            ]}
                        />
                    </Field>
                </div>
                <div className="form-grid-2">
                    <Field label="Periode">
                        <SegmentedControl
                            ariaLabel="Periode target"
                            fullWidth
                            size="lg"
                            value={period}
                            onChange={setPeriod}
                            options={[
                                { value: 'week', label: 'Pekan' },
                                { value: 'day', label: 'Hari' },
                            ]}
                        />
                    </Field>
                    <Field label="Berlaku mulai" htmlFor="tgt-from">
                        <TextInput
                            id="tgt-from"
                            type="date"
                            value={effectiveFrom}
                            onChange={(e) => setEffectiveFrom(e.target.value)}
                        />
                    </Field>
                </div>
            </form>
        </Dialog>
    );
}
