import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { backup_create } from '../../api/client';
import { describeApiError } from '../../lib/errors';
import { localTodayISO } from '../../lib/format';
import { Button, Dialog, Field, InfoBanner, TextInput } from '../../components/ui';

export function BackupCreateDialog({
    open,
    onClose,
    onCreated,
}: {
    open: boolean;
    onClose: () => void;
    onCreated: () => void;
}) {
    const [path, setPath] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fields, setFields] = useState<Record<string, string>>({});

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (!open) {
                setPassword('');
                setConfirmPassword('');
                return;
            }
            setError(null);
            setFields({});
            setPath(`/home/cadangan-mutabaah-${localTodayISO()}.mtbackup`);
            setPassword('');
            setConfirmPassword('');
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setFields({});
        if (!path.trim().endsWith('.mtbackup')) {
            setFields({ path: 'Jalur berkas harus absolut dan berakhiran .mtbackup.' });
            return;
        }
        if (password.length < 12) {
            setFields({ password: 'Kata sandi minimal 12 karakter.' });
            return;
        }
        if (password !== confirmPassword) {
            setFields({ confirmPassword: 'Konfirmasi kata sandi tidak sama.' });
            return;
        }

        setBusy(true);
        try {
            await backup_create({ path: path.trim(), password });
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
            title="Buat cadangan data"
            maxWidth={460}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>Batal</Button>
                    <Button type="submit" form="backup-create-form" variant="primary" disabled={busy}>
                        {busy ? (
                            <>
                                <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                                <span>Mencadangkan…</span>
                            </>
                        ) : 'Buat cadangan'}
                    </Button>
                </>
            }
        >
            <form id="backup-create-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                <InfoBanner>
                    Berkas cadangan dienkripsi dengan kata sandi. Aplikasi tidak menyimpan kata sandi ini; simpan di tempat aman.
                </InfoBanner>
                <Field
                    label="Lokasi berkas (.mtbackup)"
                    htmlFor="bk-path"
                    helper="Sementara isi jalur absolut (pemilih berkas belum tersedia di aplikasi ini)."
                    error={fields.path}
                >
                    <TextInput
                        id="bk-path"
                        value={path}
                        onChange={(e) => setPath(e.target.value)}
                        placeholder="/jalur/lengkap/cadangan.mtbackup"
                        disabled={busy}
                        hasError={Boolean(fields.path)}
                    />
                </Field>
                <Field
                    label="Kata sandi cadangan"
                    htmlFor="bk-pass"
                    helper="Minimal 12 karakter"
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
                    label="Ulangi kata sandi"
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
