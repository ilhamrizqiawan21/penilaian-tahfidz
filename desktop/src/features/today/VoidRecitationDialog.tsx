import { useEffect, useState } from 'react';
import { recitation_log_void } from '../../api/client';
import { describeApiError } from '../../lib/errors';
import { Button, Dialog, Field, InfoBanner, Textarea } from '../../components/ui';

/** Membatalkan satu setoran yang salah catat. Setoran tetap ada di Riwayat perubahan beserta alasannya. */
export function VoidRecitationDialog({
    open,
    onClose,
    logId,
    studentName,
    detailLabel,
    onVoided,
}: {
    open: boolean;
    onClose: () => void;
    logId: string;
    studentName: string;
    detailLabel: string;
    onVoided: () => void;
}) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setReason('');
            setError(null);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reason.trim()) {
            setError('Alasan pembatalan wajib diisi.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await recitation_log_void({ id: logId, reason: reason.trim() });
            onVoided();
            onClose();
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
            title={`Batalkan setoran ${studentName}?`}
            maxWidth={400}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>Tidak jadi</Button>
                    <Button type="submit" form="void-recitation-form" variant="destructive" disabled={busy}>
                        {busy ? 'Membatalkan…' : 'Batalkan setoran'}
                    </Button>
                </>
            }
        >
            <form id="void-recitation-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    {detailLabel}. Setoran tidak lagi dihitung di rekap dan target. Bila perlu, catat ulang dengan isian yang benar.
                </p>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                <Field label="Alasan" htmlFor="void-recitation-reason" helper="Wajib diisi, tercatat di Riwayat perubahan">
                    <Textarea
                        id="void-recitation-reason"
                        rows={3}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Mis. salah pilih santri atau salah ayat"
                    />
                </Field>
            </form>
        </Dialog>
    );
}
