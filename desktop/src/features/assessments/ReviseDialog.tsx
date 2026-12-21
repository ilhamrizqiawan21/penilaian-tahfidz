import { useState } from 'react';
import { record_revise } from '../../api/client';
import { Button, Dialog, Field, InfoBanner, Textarea } from '../../components/ui';
import { describeApiError } from '../../lib/errors';
import { t } from '../../i18n';

/** Membuat draf revisi untuk nilai yang sudah final. */
export function ReviseDialog({
    open,
    recordId,
    onClose,
    onCreated,
}: {
    open: boolean;
    recordId: string;
    onClose: () => void;
    onCreated: (assessmentId: string) => void;
}) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async () => {
        if (!reason.trim()) return;
        setBusy(true);
        setError(null);
        try {
            const created = await record_revise({ recordId, reason: reason.trim() });
            onCreated(created.id);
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
            title={t('Buat revisi nilai')}
            maxWidth={400}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>
                        {t('Batal')}
                    </Button>
                    <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => void submit()}>
                        {busy ? t('Membuat…') : t('Buat draf revisi')}
                    </Button>
                </>
            }
        >
            <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                {t('Nilai lama tetap berlaku sampai revisi selesai disimpan.')}
            </p>
            {error && <InfoBanner tone="error">{error}</InfoBanner>}
            <Field label={t('Alasan revisi')} htmlFor="revise-reason">
                <Textarea
                    id="revise-reason"
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('Jelaskan perubahan yang diperlukan')}
                />
            </Field>
        </Dialog>
    );
}
