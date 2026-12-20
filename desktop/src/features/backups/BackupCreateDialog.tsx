import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { backup_create, pick_save_path } from '../../api/client';
import { describeApiError } from '../../lib/errors';
import { localTodayISO } from '../../lib/format';
import { Button, Dialog, Field, InfoBanner, TextInput } from '../../components/ui';
import { t } from '../../i18n';

export function BackupCreateDialog({
    open,
    onClose,
    onCreated,
}: {
    open: boolean;
    onClose: () => void;
    onCreated: () => void;
}) {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fields, setFields] = useState<Record<string, string>>({});

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setPassword('');
            setConfirmPassword('');
            if (!open) return;
            setError(null);
            setFields({});
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setFields({});
        if (password.length < 12) {
            setFields({ password: t('Kata sandi minimal 12 karakter.') });
            return;
        }
        if (password !== confirmPassword) {
            setFields({ confirmPassword: t('Konfirmasi kata sandi tidak sama.') });
            return;
        }

        setBusy(true);
        try {
            const path = await pick_save_path('backup', `mutabaah-${localTodayISO()}.mtbackup`);
            if (path === null) {
                return;
            }
            await backup_create({ path, password });
            setPassword('');
            setConfirmPassword('');
            onCreated();
            onClose();
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.fields) setFields(adv.fields);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={busy}
            title={t('Buat cadangan data')}
            maxWidth={460}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>{t('Batal')}</Button>
                    <Button type="submit" form="backup-create-form" variant="primary" disabled={busy}>
                        {busy ? (
                            <>
                                <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                                <span>{t('Mencadangkan…')}</span>
                            </>
                        ) : t('Pilih lokasi & simpan')}
                    </Button>
                </>
            }
        >
            <form id="backup-create-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                <InfoBanner>
                    {t('Berkas cadangan dikunci dengan kata sandi. Aplikasi tidak menyimpan kata sandi ini, jadi catat di tempat aman. Tanpa kata sandi, cadangan tidak bisa dibuka.')}
                </InfoBanner>
                <Field
                    label={t('Kata sandi cadangan')}
                    htmlFor="bk-pass"
                    helper={t('Minimal 12 karakter')}
                    error={fields.password}
                >
                    <TextInput
                        id="bk-pass"
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={busy}
                        hasError={Boolean(fields.password)}
                    />
                </Field>
                <Field
                    label={t('Ulangi kata sandi')}
                    htmlFor="bk-pass-confirm"
                    error={fields.confirmPassword}
                >
                    <TextInput
                        id="bk-pass-confirm"
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        disabled={busy}
                        hasError={Boolean(fields.confirmPassword)}
                    />
                </Field>
            </form>
        </Dialog>
    );
}
