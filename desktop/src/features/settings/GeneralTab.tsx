import { useEffect, useState } from 'react';
import { Minus, Monitor, Moon, Plus, Sun } from 'lucide-react';
import { rubrics_list } from '../../api/client';
import type { RubricSummary, Settings } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { SettingsLayout } from './SettingsLayout';
import { Card, Field, IconButton, InfoBanner, SegmentedControl, Select, Textarea, TextInput } from '../../components/ui';
import { describeApiError } from '../../lib/errors';

export function GeneralSettingsTab() {
    const { settings, saveSettings } = useApp();
    const [teacherName, setTeacherName] = useState(settings?.teacherName ?? '');
    const [institutionName, setInstitutionName] = useState(settings?.institutionName ?? '');
    const [reportFooter, setReportFooter] = useState(settings?.reportFooter ?? '');
    const [rubrics, setRubrics] = useState<RubricSummary[]>([]);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        rubrics_list({ includeArchived: false }).then(setRubrics).catch(() => {});
    }, []);

    useEffect(() => {
        if (!settings) return;
        const timer = window.setTimeout(() => {
            setTeacherName(settings.teacherName);
            setInstitutionName(settings.institutionName);
            setReportFooter(settings.reportFooter);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [settings]);

    const persist = async (patch: Partial<Settings>) => {
        setError(null);
        setStatusMsg('Menyimpan…');
        try {
            await saveSettings(patch);
            setStatusMsg('Perubahan tersimpan sendiri');
        } catch (err) {
            setError(describeApiError(err).message);
            setStatusMsg(null);
        }
    };

    const quranSize = settings?.quranFontSize ?? 28;
    const reminderVal = settings?.backupReminderDays === null ? 'none' : String(settings?.backupReminderDays ?? 7);

    return (
        <SettingsLayout active="general">
            {error && <InfoBanner tone="error">{error}</InfoBanner>}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: 16, alignItems: 'start' }}>
                <Card title="Umum">
                    <div className="form-grid-2">
                        <Field label="Nama guru" htmlFor="set-teacher">
                            <TextInput
                                id="set-teacher"
                                value={teacherName}
                                onChange={(e) => setTeacherName(e.target.value)}
                                onBlur={() => {
                                    if (settings && teacherName !== settings.teacherName) {
                                        void persist({ teacherName: teacherName.trim() });
                                    }
                                }}
                            />
                        </Field>
                        <Field label="Nama pondok atau sekolah" htmlFor="set-inst">
                            <TextInput
                                id="set-inst"
                                value={institutionName}
                                onChange={(e) => setInstitutionName(e.target.value)}
                                placeholder="Ditulis di kop rekap wali"
                                onBlur={() => {
                                    if (settings && institutionName !== settings.institutionName) {
                                        void persist({ institutionName: institutionName.trim() });
                                    }
                                }}
                            />
                        </Field>
                    </div>
                    <div className="form-grid-2">
                        <Field label="Awal pekan">
                            <SegmentedControl
                                ariaLabel="Awal pekan"
                                fullWidth
                                size="lg"
                                value={settings?.weekStartsOn ?? 'monday'}
                                onChange={(val) => void persist({ weekStartsOn: val })}
                                options={[
                                    { value: 'monday', label: 'Senin' },
                                    { value: 'saturday', label: 'Sabtu' },
                                    { value: 'sunday', label: 'Ahad' },
                                ]}
                            />
                        </Field>
                        <Field label="Kriteria nilai yang langsung dipilih" htmlFor="set-rubric">
                            <Select
                                id="set-rubric"
                                value={settings?.defaultRubricId ?? ''}
                                onChange={(e) => void persist({ defaultRubricId: e.target.value || null })}
                            >
                                <option value="">Belum dipilih</option>
                                {rubrics.map((r) => (
                                    <option key={r.id} value={r.id}>{r.name}</option>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <Field
                        label="Penutup rekap wali"
                        htmlFor="set-footer"
                        helper="Ditambahkan di akhir teks WhatsApp dan di bawah rekap cetak."
                    >
                        <Textarea
                            id="set-footer"
                            rows={2}
                            value={reportFooter}
                            onChange={(e) => setReportFooter(e.target.value)}
                            onBlur={() => {
                                if (settings && reportFooter !== settings.reportFooter) {
                                    void persist({ reportFooter: reportFooter.trim() });
                                }
                            }}
                        />
                    </Field>
                </Card>

                <Card title="Tampilan dan pengingat">
                    <Field label="Tema">
                        <SegmentedControl
                            ariaLabel="Tema aplikasi"
                            fullWidth
                            size="lg"
                            value={settings?.theme ?? 'system'}
                            onChange={(theme) => void persist({ theme })}
                            options={[
                                { value: 'light', label: 'Terang', icon: <Sun size={15} strokeWidth={1.75} aria-hidden="true" /> },
                                { value: 'dark', label: 'Gelap', icon: <Moon size={15} strokeWidth={1.75} aria-hidden="true" /> },
                                { value: 'system', label: 'Sistem', icon: <Monitor size={15} strokeWidth={1.75} aria-hidden="true" /> },
                            ]}
                        />
                    </Field>
                    <Field label="Ukuran huruf ayat" right="22–40 px">
                        <div className="row-inline" style={{ gap: 8 }}>
                            <IconButton
                                size="lg"
                                label="Perkecil huruf ayat"
                                disabled={quranSize <= 22}
                                onClick={() => void persist({ quranFontSize: Math.max(22, quranSize - 2) })}
                            >
                                <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                            <span className="tnum" style={{ minWidth: 56, textAlign: 'center', fontWeight: 600 }}>
                                {quranSize} px
                            </span>
                            <IconButton
                                size="lg"
                                label="Perbesar huruf ayat"
                                disabled={quranSize >= 40}
                                onClick={() => void persist({ quranFontSize: Math.min(40, quranSize + 2) })}
                            >
                                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                            </IconButton>
                        </div>
                    </Field>
                    <Field label="Pengingat cadangan">
                        <SegmentedControl
                            ariaLabel="Pengingat cadangan"
                            fullWidth
                            size="lg"
                            value={reminderVal}
                            onChange={(v) => void persist({ backupReminderDays: v === '3' ? 3 : v === '7' ? 7 : null })}
                            options={[
                                { value: '3', label: '3 hari' },
                                { value: '7', label: '7 hari' },
                                { value: 'none', label: 'Tidak' },
                            ]}
                        />
                    </Field>
                </Card>
            </div>
            <p className="helper-footer" style={{ textAlign: 'right' }}>
                {statusMsg ?? 'Perubahan tersimpan sendiri'}
            </p>
        </SettingsLayout>
    );
}
