import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { pick_open_path, restore_confirm, restore_preview } from '../../api/client';
import type { RestorePreview } from '../../api/types';
import { BACKUP_TABLE_LABELS } from '../../lib/backupLabels';
import { errorText } from '../../lib/errors';
import { fileLabel } from '../../lib/filePath';
import { Button, Dialog, Field, InfoBanner, TextInput } from '../../components/ui';
import { t } from '../../i18n';

export function RestoreDialog({
    open,
    onClose,
    initialPath = '',
    onRestored,
}: {
    open: boolean;
    onClose: () => void;
    initialPath?: string;
    onRestored: () => Promise<void>;
}) {
    const [path, setPath] = useState(initialPath);
    const [password, setPassword] = useState('');
    const [preview, setPreview] = useState<RestorePreview | null>(null);
    const [confirmation, setConfirmation] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (!open) {
                setPassword('');
                setPreview(null);
                setConfirmation('');
                return;
            }
            setPath(initialPath);
            setPassword('');
            setPreview(null);
            setConfirmation('');
            setError(null);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open, initialPath]);

    const handlePickFile = async () => {
        setError(null);
        try {
            const chosen = await pick_open_path('backup');
            if (chosen === null) return;
            setPath(chosen);
        } catch (err) {
            setError(errorText(err));
        }
    };

    const handlePreview = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!path.trim()) {
            setError(t('Pilih berkas cadangan (.mtbackup) terlebih dahulu.'));
            return;
        }
        if (!password) {
            setError(t('Masukkan kata sandi cadangan.'));
            return;
        }
        setBusy(true);
        try {
            const res = await restore_preview({ path: path.trim(), password });
            setPreview(res);
        } catch (err) {
            setError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const handleConfirm = async () => {
        if (!preview || confirmation !== 'GANTI DATA') return;
        setError(null);
        setBusy(true);
        try {
            await restore_confirm({
                stagingId: preview.stagingId,
                password,
                confirmation: 'GANTI DATA',
            });
            setPassword('');
            setPreview(null);
            setConfirmation('');
            await onRestored();
            onClose();
        } catch (err) {
            setError(errorText(err));
        } finally {
            setBusy(false);
        }
    };

    const countEntries = preview ? Object.entries(preview.counts) : [];

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={busy}
            title={preview ? t('Pulihkan data dari cadangan?') : t('Pulihkan dari berkas cadangan')}
            maxWidth={460}
            actions={
                preview ? (
                    <>
                        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('Batal')}</Button>
                        <Button
                            variant="destructive"
                            disabled={busy || confirmation !== 'GANTI DATA'}
                            onClick={() => void handleConfirm()}
                        >
                            {busy ? (
                                <>
                                    <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                                    <span>{t('Memulihkan…')}</span>
                                </>
                            ) : t('Ganti data')}
                        </Button>
                    </>
                ) : (
                    <>
                        <Button variant="ghost" onClick={onClose} disabled={busy}>{t('Batal')}</Button>
                        <Button type="submit" form="restore-preview-form" variant="primary" disabled={busy || !path.trim()}>
                            {busy ? (
                                <>
                                    <LoaderCircle size={16} strokeWidth={1.75} className="spin" aria-hidden="true" />
                                    <span>{t('Memeriksa berkas…')}</span>
                                </>
                            ) : t('Periksa isi cadangan')}
                        </Button>
                    </>
                )
            }
        >
            {error && <InfoBanner tone="error">{error}</InfoBanner>}

            {!preview ? (
                <form id="restore-preview-form" className="stack-md" onSubmit={(e) => void handlePreview(e)}>
                    <Field label={t('Berkas cadangan (.mtbackup)')}>
                        <div className="row-inline" style={{ gap: 8 }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <TextInput
                                    value={path && fileLabel(path)}
                                    readOnly
                                    placeholder={t('Belum ada berkas dipilih')}
                                    disabled={busy}
                                />
                            </div>
                            <Button variant="secondary" disabled={busy} onClick={() => void handlePickFile()}>
                                {t('Pilih…')}
                            </Button>
                        </div>
                    </Field>
                    <Field label={t('Kata sandi cadangan')} htmlFor="rs-pass">
                        <TextInput
                            id="rs-pass"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={busy}
                        />
                    </Field>
                </form>
            ) : (
                <div className="stack-md">
                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)', wordBreak: 'break-all' }} className="tnum">
                        {t('Berkas:')} {fileLabel(path)} {t('· dibuat dengan aplikasi versi')} {preview.manifest.appVersion}
                    </p>
                    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>{t('Data')}</th>
                                    <th className="col-right" style={{ width: 84 }}>{t('Sekarang')}</th>
                                    <th className="col-right" style={{ width: 84 }}>{t('Dari berkas')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {countEntries.map(([key, counts]) => {
                                    const changed = counts.current !== counts.incoming;
                                    return (
                                        <tr key={key}>
                                            <td>{t(BACKUP_TABLE_LABELS[key] ?? key)}</td>
                                            <td className="col-right tnum">{counts.current}</td>
                                            <td
                                                className="col-right tnum"
                                                style={changed ? { color: 'var(--accent-attention)', fontWeight: 600 } : undefined}
                                            >
                                                {counts.incoming}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <p style={{ fontSize: 13 }}>
                        {t('Data sekarang akan diganti seluruhnya. Salinan data sekarang disimpan dulu di folder data sebelum proses dimulai.')}
                    </p>
                    <Field label={t('Ketik GANTI DATA untuk melanjutkan')} htmlFor="rs-confirm">
                        <TextInput
                            id="rs-confirm"
                            value={confirmation}
                            onChange={(e) => setConfirmation(e.target.value)}
                            placeholder="GANTI DATA"
                            disabled={busy}
                        />
                    </Field>
                </div>
            )}
        </Dialog>
    );
}
