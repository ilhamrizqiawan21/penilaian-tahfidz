import { useEffect, useState } from 'react';
import { Minus, Monitor, Moon, Plus, Sun } from 'lucide-react';
import { rubrics_list } from '../../api/client';
import type { RubricSummary, Settings } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { SettingsLayout } from './SettingsLayout';
import { Card, Field, IconButton, InfoBanner, SegmentedControl, Select, Textarea, TextInput, TimeZoneSelect } from '../../components/ui';
import { describeApiError } from '../../lib/errors';
import { useAutosaveText } from '../../lib/useAutosaveText';
import { t } from '../../i18n';

export function GeneralSettingsTab() {
    const { settings, saveSettings } = useApp();
    const [rubrics, setRubrics] = useState<RubricSummary[]>([]);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        rubrics_list({ includeArchived: false }).then(setRubrics).catch(() => {});
    }, []);

    const persist = async (patch: Partial<Settings>) => {
        setError(null);
        setStatusMsg(t('Menyimpan…'));
        try {
            await saveSettings(patch);
            setStatusMsg(t('Perubahan tersimpan sendiri'));
        } catch (err) {
            setError(describeApiError(err).message);
            setStatusMsg(null);
        }
    };

    const teacherName = useAutosaveText(settings?.teacherName ?? '', (value) => persist({ teacherName: value }));
    const institutionName = useAutosaveText(settings?.institutionName ?? '', (value) => persist({ institutionName: value }));
    const reportFooter = useAutosaveText(settings?.reportFooter ?? '', (value) => persist({ reportFooter: value }));

    const quranSize = settings?.quranFontSize ?? 28;
    const reminderVal = settings?.backupReminderDays === null ? 'none' : String(settings?.backupReminderDays ?? 7);

    return (
        <SettingsLayout active="general">
            {error && <InfoBanner tone="error">{error}</InfoBanner>}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: 16, alignItems: 'start' }}>
                <Card title={t('Umum')}>
                    <div className="form-grid-2">
                        <Field label={t('Nama guru')} htmlFor="set-teacher">
                            <TextInput
                                id="set-teacher"
                                value={teacherName.value}
                                onChange={(e) => teacherName.change(e.target.value)}
                                onBlur={teacherName.flush}
                            />
                        </Field>
                        <Field label={t('Nama pondok atau sekolah')} htmlFor="set-inst">
                            <TextInput
                                id="set-inst"
                                value={institutionName.value}
                                onChange={(e) => institutionName.change(e.target.value)}
                                placeholder={t('Ditulis di kop rekap wali')}
                                onBlur={institutionName.flush}
                            />
                        </Field>
                    </div>
                    <div className="form-grid-2">
                        <Field label={t('Awal pekan')}>
                            <SegmentedControl
                                ariaLabel={t('Awal pekan')}
                                fullWidth
                                size="lg"
                                value={settings?.weekStartsOn ?? 'monday'}
                                onChange={(val) => void persist({ weekStartsOn: val })}
                                options={[
                                    { value: 'monday', label: t('Senin') },
                                    { value: 'saturday', label: t('Sabtu') },
                                    { value: 'sunday', label: t('Ahad') },
                                ]}
                            />
                        </Field>
                        <Field label={t('Kriteria nilai yang langsung dipilih')} htmlFor="set-rubric">
                            <Select
                                id="set-rubric"
                                value={settings?.defaultRubricId ?? ''}
                                onChange={(e) => void persist({ defaultRubricId: e.target.value || null })}
                            >
                                <option value="">{t('Belum dipilih')}</option>
                                {rubrics.map((r) => (
                                    <option key={r.id} value={r.id}>{r.name}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <Field
                        label={t('Zona waktu')}
                        htmlFor="set-timezone"
                        helper={t('Menentukan jam dan tanggal hari ini di aplikasi.')}
                    >
                        <TimeZoneSelect
                            id="set-timezone"
                            value={settings?.timezone ?? 'Asia/Jakarta'}
                            onChange={(timezone) => void persist({ timezone })}
                        />
                    </Field>
                    <Field
                        label={t('Penutup rekap wali')}
                        htmlFor="set-footer"
                        helper={t('Ditambahkan di akhir teks WhatsApp dan di bawah rekap cetak.')}
                    >
                        <Textarea
                            id="set-footer"
                            rows={2}
                            value={reportFooter.value}
                            onChange={(e) => reportFooter.change(e.target.value)}
                            onBlur={reportFooter.flush}
                        />
                    </Field>
                </Card>

                <Card title={t('Tampilan dan pengingat')}>
                    <Field label={t('Tema')}>
                        <SegmentedControl
                            ariaLabel={t('Tema aplikasi')}
                            fullWidth
                            size="lg"
                            value={settings?.theme ?? 'system'}
                            onChange={(theme) => void persist({ theme })}
                            options={[
                                { value: 'light', label: t('Terang'), icon: <Sun size={15} strokeWidth={1.75} aria-hidden="true" /> },
                                { value: 'dark', label: t('Gelap'), icon: <Moon size={15} strokeWidth={1.75} aria-hidden="true" /> },
                                { value: 'system', label: t('Sistem'), icon: <Monitor size={15} strokeWidth={1.75} aria-hidden="true" /> },
                            ]}
                        />
                    </Field>
                    <Field label={t('Ukuran huruf ayat')}>
                        <div className="row-inline" style={{ gap: 8 }}>
                            <IconButton
                                size="lg"
                                label={t('Perkecil huruf ayat')}
                                disabled={quranSize <= 22}
                                onClick={() => void persist({ quranFontSize: Math.max(22, quranSize - 2) })}
                            >
                                <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                            <span className="tnum" style={{ minWidth: 56, textAlign: 'center', fontWeight: 600 }}>
                                {quranSize}
                            </span>
                            <IconButton
                                size="lg"
                                label={t('Perbesar huruf ayat')}
                                disabled={quranSize >= 40}
                                onClick={() => void persist({ quranFontSize: Math.min(40, quranSize + 2) })}
                            >
                                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                        </div>
                    </Field>
                    <Field label={t('Pengingat cadangan')}>
                        <SegmentedControl
                            ariaLabel={t('Pengingat cadangan')}
                            fullWidth
                            size="lg"
                            value={reminderVal}
                            onChange={(v) => void persist({ backupReminderDays: v === '3' ? 3 : v === '7' ? 7 : null })}
                            options={[
                                { value: '3', label: t('3 hari') },
                                { value: '7', label: t('7 hari') },
                                { value: 'none', label: t('Tidak') },
                            ]}
                        />
                    </Field>
                </Card>
            </div>
            <p className="helper-footer" style={{ textAlign: 'right' }}>
                {statusMsg ?? t('Perubahan tersimpan sendiri')}
            </p>
        </SettingsLayout>
    );
}
