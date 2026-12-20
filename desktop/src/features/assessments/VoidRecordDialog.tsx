import { useEffect, useState } from 'react';
import { record_void } from '../../api/client';
import { describeApiError } from '../../lib/errors';
import { Button, Dialog, Field, InfoBanner, Textarea } from '../../components/ui';
import { t } from '../../i18n';

export function VoidRecordDialog({
    open,
    onClose,
    recordId,
    studentName,
    detailLabel,
    onVoided,
}: {
    open: boolean;
    onClose: () => void;
    recordId: string;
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
            setError(t('Alasan pembatalan wajib diisi.'));
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await record_void({ recordId, reason: reason.trim() });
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
            title={t('Batalkan nilai {0}?', studentName)}
            maxWidth={400}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>{t('Tidak jadi')}</Button>
                    <Button type="submit" form="void-record-form" variant="destructive" disabled={busy}>
                        {busy ? t('Membatalkan…') : t('Batalkan nilai')}
                    </Button>
                </>
            }
        >
            <form id="void-record-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    {detailLabel}{t('. Nilai tidak lagi dipakai di rekap dan profil. Riwayatnya tetap tersimpan.')}
                </p>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                <Field label={t('Alasan')} htmlFor="void-reason" helper={t('Wajib diisi, tercatat di Riwayat perubahan')}>
                    <Textarea
                        id="void-reason"
                        rows={3}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={t('Mis. santri sakit, diulang pekan depan')}
                    />
                </Field>
            </form>
        </Dialog>
    );
}
