import { useCallback, useEffect, useState } from 'react';
import { HardDriveDownload, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { backups_list, pick_open_path } from '../../api/client';
import type { BackupRun, Settings } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    EmptyState,
    ErrorState,
    PageHeader,
    SegmentedControl,
    SkeletonRows,
} from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { describeApiError, formatBackupErrorCode } from '../../lib/errors';
import { fileLabel, isReopenable } from '../../lib/filePath';
import { BackupCreateDialog } from './BackupCreateDialog';
import { RestoreDialog } from './RestoreDialog';
import { t } from '../../i18n';

export function BackupsPage() {
    const { settings, saveSettings, refreshBackups, refreshAll, dataVersion } = useApp();
    const [runs, setRuns] = useState<BackupRun[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [restoreOpen, setRestoreOpen] = useState(false);
    const [restorePath, setRestorePath] = useState('');

    const loadRuns = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const list = await backups_list();
            setRuns(list);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadRuns();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadRuns, dataVersion]);

    const latestOk = runs.find((r) => r.completedAt && !r.errorCode);
    const reminderValue = settings?.backupReminderDays === null
        ? 'none'
        : String(settings?.backupReminderDays ?? 7);

    const handleReminderChange = async (val: string) => {
        const next: Settings['backupReminderDays'] = val === '3' ? 3 : val === '7' ? 7 : null;
        try {
            await saveSettings({ backupReminderDays: next });
        } catch (err) {
            setError(describeApiError(err).message);
        }
    };

    const opLabel = (op: BackupRun['operation']) => {
        if (op === 'restore') return t('Pemulihan');
        if (op === 'auto') return t('Cadangan sebelum pemulihan');
        return t('Cadangan');
    };

    return (
        <AppShell crumbs={[{ label: t('Lainnya') }, { label: t('Cadangan data') }]} showGroupPicker={false}>
            <PageHeader
                title={t('Cadangan data')}
                subtitle={t('Semua data tersimpan di komputer ini saja. Cadangkan rutin ke flashdisk atau folder lain.')}
            />

            <Card>
                <div className="row-inline backup-latest">
                    {latestOk ? (
                        <ShieldCheck size={20} strokeWidth={1.75} style={{ color: 'var(--success)', flexShrink: 0 }} aria-hidden="true" />
                    ) : (
                        <ShieldAlert size={20} strokeWidth={1.75} style={{ color: 'var(--accent-attention)', flexShrink: 0 }} aria-hidden="true" />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="tnum" style={{ fontSize: 14, fontWeight: 600 }}>
                            {latestOk
                                ? t('Data terakhir dicadangkan {0}', formatDateTime(latestOk.completedAt))
                                : t('Belum ada cadangan data yang selesai')}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--muted-foreground)', overflowWrap: 'anywhere' }}>
                            {latestOk?.filePath ? fileLabel(latestOk.filePath) : t('Berkas cadangan dikunci dengan kata sandi')}
                        </div>
                    </div>
                    <Button
                        variant="primary"
                        icon={<HardDriveDownload size={16} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => setCreateOpen(true)}
                    >
                        {t('Cadangkan sekarang')}
                    </Button>
                </div>
            </Card>

            <div className="split-aside">
                <Card title={t('Riwayat cadangan')} flush={false}>
                    {loading && <SkeletonRows count={4} label={t('Memuat riwayat cadangan…')} />}
                    {error && !loading && (
                        <ErrorState
                            title={t('Riwayat cadangan gagal dimuat')}
                            message={error}
                            onRetry={() => void loadRuns()}
                        />
                    )}
                    {!loading && !error && runs.length === 0 && (
                        <EmptyState
                            icon={<HardDriveDownload size={20} strokeWidth={1.75} />}
                            title={t('Belum ada riwayat cadangan')}
                            description={t('Buat cadangan pertama agar data santri dan setoran aman.')}
                            action={
                                <Button variant="secondary" onClick={() => setCreateOpen(true)}>
                                    {t('Cadangkan sekarang')}
                                </Button>
                            }
                        />
                    )}
                    {!loading && !error && runs.length > 0 && (
                        <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 8 }}>
                            <table className="data-table is-cards is-backups">
                                <thead>
                                    <tr>
                                        <th>{t('Waktu')}</th>
                                        <th style={{ width: 128 }}>{t('Jenis')}</th>
                                        <th style={{ width: 130 }}>{t('Status')}</th>
                                        <th className="col-right" style={{ width: 92 }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {runs.map((r) => (
                                        <tr key={r.id}>
                                            <td>
                                                <div className="tnum" style={{ fontWeight: 500 }}>
                                                    {formatDateTime(r.completedAt ?? r.startedAt)}
                                                </div>
                                                {r.filePath && (
                                                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)', wordBreak: 'break-all' }}>
                                                        {fileLabel(r.filePath)}
                                                    </div>
                                                )}
                                            </td>
                                            <td>{opLabel(r.operation)}</td>
                                            <td>
                                                {r.errorCode ? (
                                                    <span style={{ color: 'var(--destructive)', fontSize: 12 }}>
                                                        {t('Gagal:')} {formatBackupErrorCode(r.errorCode)}
                                                    </span>
                                                ) : r.completedAt ? (
                                                    <span style={{ color: 'var(--success)', fontSize: 12, fontWeight: 500 }}>
                                                        {t('Selesai')}
                                                    </span>
                                                ) : (
                                                    <span style={{ color: 'var(--muted-foreground)', fontSize: 12 }}>
                                                        {t('Berjalan')}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="col-right">
                                                {r.filePath && r.operation !== 'restore' && !r.errorCode && (
                                                    <Button
                                                        variant="link"
                                                        onClick={() => {
                                                            setRestorePath(r.filePath && isReopenable(r.filePath) ? r.filePath : '');
                                                            setRestoreOpen(true);
                                                        }}
                                                    >
                                                        {t('Pulihkan…')}
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>

                <div className="stack-lg">
                    <Card title={t('Pengingat cadangan')}>
                        <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            {t('Muncul di menu samping bila belum mencadangkan dalam jangka waktu ini.')}
                        </p>
                        <SegmentedControl
                            ariaLabel={t('Pengingat cadangan')}
                            fullWidth
                            value={reminderValue}
                            onChange={(v) => void handleReminderChange(v)}
                            options={[
                                { value: '3', label: t('3 hari') },
                                { value: '7', label: t('7 hari') },
                                { value: 'none', label: t('Tidak') },
                            ]}
                        />
                    </Card>

                    <Card title={t('Pulihkan dari berkas')}>
                        <div className="row-inline" style={{ alignItems: 'flex-start', gap: 8 }}>
                            <TriangleAlert size={16} strokeWidth={1.75} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                            <p style={{ fontSize: 13 }}>
                                {t('Memulihkan akan mengganti seluruh data sekarang dengan isi berkas cadangan. Sebelum mulai, aplikasi menampilkan isi berkas dan meminta Anda mengetik GANTI DATA.')}
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            onClick={async () => {
                                setError(null);
                                try {
                                    const chosen = await pick_open_path('backup');
                                    if (chosen === null) return;
                                    setRestorePath(chosen);
                                    setRestoreOpen(true);
                                } catch (err) {
                                    setError(describeApiError(err).message);
                                }
                            }}
                        >
                            {t('Pilih berkas cadangan…')}
                        </Button>
                    </Card>
                </div>
            </div>

            <BackupCreateDialog
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                onCreated={() => {
                    void loadRuns();
                    void refreshBackups();
                }}
            />

            <RestoreDialog
                open={restoreOpen}
                onClose={() => setRestoreOpen(false)}
                initialPath={restorePath}
                onRestored={async () => {
                    await refreshAll();
                    await loadRuns();
                }}
            />
        </AppShell>
    );
}
