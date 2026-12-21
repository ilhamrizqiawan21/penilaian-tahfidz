import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Check, CircleAlert, LoaderCircle } from 'lucide-react';
import {
    group_create,
    group_update,
    rubric_create,
    rubric_version_publish,
    settings_update,
    setup_status,
    student_create,
    student_update,
} from '../../api/client';
import type { Rubric, Settings } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { describeApiError } from '../../lib/errors';
import { deviceTimeZone } from '../../lib/timeZones';
import { BrandMark, Button, Checkbox, Field, IconButton, InfoBanner, SegmentedControl, TextInput, TimeZoneSelect } from '../../components/ui';
import { usePhone } from '../../lib/usePhone';
import { LanguageSwitch } from '../../components/layout/LanguageSwitch';
import { msg, t, translateMessage } from '../../i18n';

type StepMeta = { num: number; title: string; desc: string };

const STEPS: StepMeta[] = [
    { num: 1, title: msg('Menyiapkan mushaf'), desc: msg('114 surah dan 6.236 ayat diperiksa') },
    { num: 2, title: msg('Nama guru dan lembaga'), desc: msg('Dipakai di rekap untuk wali') },
    { num: 3, title: msg('Pengingat cadangan'), desc: msg('Jadwal pengingat pencadangan data') },
    { num: 4, title: msg('Halaqah pertama'), desc: msg('Nama halaqah dan santri awal') },
];

export function OnboardingPage() {
    const navigate = useNavigate();
    const phone = usePhone();
    const { setup, settings, refreshSetup, refreshAll, refreshSurahs, setActiveGroupId } = useApp();

    const [step, setStep] = useState<number>(setup?.quran === 'ready' ? 2 : 1);
    const [teacherName, setTeacherName] = useState(settings?.teacherName ?? '');
    const [institutionName, setInstitutionName] = useState(settings?.institutionName ?? '');
    const [weekStartsOn, setWeekStartsOn] = useState<Settings['weekStartsOn']>(settings?.weekStartsOn ?? 'monday');
    const [timezone, setTimezone] = useState<string>(() =>
        setup?.onboardingCompleted && settings ? settings.timezone : deviceTimeZone(),
    );
    const [backupReminderDays, setBackupReminderDays] = useState<string>(
        settings?.backupReminderDays === null ? 'none' : String(settings?.backupReminderDays ?? 7),
    );
    const [groupName, setGroupName] = useState('');
    const [studentName, setStudentName] = useState('');
    const [studentCode, setStudentCode] = useState('MT-001');
    const [createBasicRubric, setCreateBasicRubric] = useState(true);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fields, setFields] = useState<Record<string, string>>({});

    // Polling setup_status saat mushaf sedang diimpor
    useEffect(() => {
        if (setup?.quran === 'ready' || setup?.quran === 'failed') return;
        let cancelled = false;
        const timer = window.setInterval(async () => {
            try {
                const st = await setup_status();
                if (cancelled) return;
                if (st.quran === 'ready') {
                    await refreshSetup();
                    await refreshSurahs();
                    setStep((s) => (s === 1 ? 2 : s));
                } else if (st.quran === 'failed') {
                    await refreshSetup();
                }
            } catch {
                /* coba ulang di interval berikutnya */
            }
        }, 1200);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [setup?.quran, refreshSetup, refreshSurahs]);

    const handleRetryStatus = async () => {
        setError(null);
        try {
            const st = await refreshSetup();
            if (st.quran === 'ready') {
                await refreshSurahs();
                setStep(2);
            }
        } catch (err) {
            setError(describeApiError(err).message);
        }
    };

    const handleStep2 = async () => {
        setError(null);
        setFields({});
        if (!teacherName.trim()) {
            setFields({ teacherName: t('Nama guru wajib diisi.') });
            return;
        }
        setBusy(true);
        try {
            await settings_update({
                teacherName: teacherName.trim(),
                institutionName: institutionName.trim(),
                weekStartsOn,
                timezone,
            });
            setStep(3);
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.fields) setFields(adv.fields);
        } finally {
            setBusy(false);
        }
    };

    const handleStep3 = async () => {
        setError(null);
        setBusy(true);
        try {
            const reminder: Settings['backupReminderDays'] = backupReminderDays === '3'
                ? 3
                : backupReminderDays === '7'
                    ? 7
                    : null;
            await settings_update({ backupReminderDays: reminder });
            setStep(4);
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    // Data yang sudah tersimpan diingat agar percobaan ulang tidak membuatnya dua kali.
    const saved = useRef<{ groupId: string; studentId: string; rubric: Rubric | null }>({ groupId: '', studentId: '', rubric: null });

    const saveFirstGroup = async () => {
        const name = groupName.trim();
        if (!name) return;
        if (saved.current.groupId) await group_update({ id: saved.current.groupId, name });
        else saved.current.groupId = (await group_create({ name })).id;
    };

    const saveFirstStudent = async () => {
        if (!studentName.trim()) return;
        const student = {
            name: studentName.trim(),
            code: studentCode.trim() || 'MT-001',
            gender: null,
            guardianName: null,
            guardianPhone: null,
            notes: null,
            groupIds: saved.current.groupId ? [saved.current.groupId] : [],
        };
        if (saved.current.studentId) await student_update({ id: saved.current.studentId, ...student });
        else saved.current.studentId = (await student_create(student)).id;
    };

    const publishBasicRubric = async () => {
        if (!createBasicRubric) return;
        saved.current.rubric ??= await rubric_create({ name: t('Tahfidz dasar'), preset: 'tahfidz_basic' });
        const draft = saved.current.rubric.versions.find((v) => v.status === 'draft');
        if (!draft) return;
        await rubric_version_publish({ rubricId: saved.current.rubric.id, versionId: draft.id });
        saved.current.rubric = { ...saved.current.rubric, versions: [] };
    };

    const handleFinish = async () => {
        setError(null);
        setFields({});
        setBusy(true);
        try {
            await saveFirstGroup();
            await saveFirstStudent();
            await publishBasicRubric();
            await settings_update({ onboardingCompleted: true });
            await refreshAll();
            if (saved.current.groupId) setActiveGroupId(saved.current.groupId);
            navigate('/today', { replace: true });
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.fields) setFields(adv.fields);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="onboard">
            {phone && (
                <header className="phone-bar">
                    {step > 1 && (
                        <IconButton label={t('Kembali')} onClick={() => setStep(step - 1)} disabled={busy}>
                            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                    )}
                    <div>
                        <h1>Mutaba’ah Tahfidz</h1>
                        <p>{t('Langkah {0} dari 4', step)}</p>
                    </div>
                </header>
            )}
            {phone && (
                <progress className="onboard-progress" max={4} value={step} aria-label={t('Langkah {0} dari 4', step)} />
            )}
            {!phone && (
            <aside className="onboard-aside">
                <div className="row-inline" style={{ gap: 10 }}>
                    <BrandMark />
                    <span style={{ fontSize: 16, fontWeight: 700 }}>Mutaba’ah Tahfidz</span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                    {t('Persiapan ini cukup sekali di awal.')}
                </p>
                <LanguageSwitch />

                <ol className="stack-sm" style={{ marginTop: 8 }}>
                    {STEPS.map((s) => {
                        const isDone = s.num < step || (s.num === 1 && setup?.quran === 'ready');
                        const isNow = s.num === step;
                        return (
                            <li
                                key={s.num}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 12,
                                    minHeight: 52,
                                }}
                            >
                                <span
                                    aria-hidden="true"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 24,
                                        height: 24,
                                        borderRadius: '50%',
                                        fontSize: 12,
                                        fontWeight: 700,
                                        flexShrink: 0,
                                        background: isDone
                                            ? 'var(--success)'
                                            : isNow
                                                ? 'var(--primary)'
                                                : 'var(--card)',
                                        color: isDone || isNow ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                                        border: isDone || isNow ? '0' : '1px solid var(--input)',
                                    }}
                                >
                                    {isDone ? <Check size={14} strokeWidth={2.2} /> : s.num}
                                </span>
                                <div style={{ minWidth: 0 }}>
                                    <div
                                        style={{
                                            fontSize: 14,
                                            fontWeight: isNow ? 600 : 500,
                                            color: isNow || isDone ? 'var(--foreground)' : 'var(--muted-foreground)',
                                        }}
                                    >
                                        {t(s.title)}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>{t(s.desc)}</div>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </aside>
            )}

            <main className="onboard-main">
                <div className="stack-lg" style={{ width: '100%', maxWidth: 480 }}>
                    {phone && (
                        <div className="onboard-language">
                            <LanguageSwitch />
                        </div>
                    )}

                    {error && (
                        <InfoBanner tone="error">
                            {error}
                        </InfoBanner>
                    )}

                    {step === 1 && (
                        <>
                            <div>
                                <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                                    {t('Langkah 1 dari 4')}
                                </p>
                                <h1 className="page-title" style={{ marginTop: 4 }}>{t('Menyiapkan mushaf')}</h1>
                            </div>
                            {setup?.quran === 'failed' ? (
                                <div className="stack-md">
                                    <InfoBanner tone="error" icon={<CircleAlert size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />}>
                                        <div className="stack-sm">
                                            <strong>{t('Teks Al-Qur’an gagal disiapkan.')}</strong>
                                            <span>{setup.quranError ? translateMessage(setup.quranError) : t('Berkas mushaf belum dapat dibaca.')}</span>
                                        </div>
                                    </InfoBanner>
                                    <Button variant="primary" onClick={() => void handleRetryStatus()}>
                                        {t('Periksa lagi')}
                                    </Button>
                                </div>
                            ) : setup?.quran === 'ready' ? (
                                <div className="stack-md">
                                    <InfoBanner>
                                        {t('Mushaf lengkap 114 surah dan 6.236 ayat sudah siap dibaca tanpa internet.')}
                                    </InfoBanner>
                                    <div className="onboard-actions is-end">
                                        <Button variant="primary" onClick={() => setStep(2)}>{t('Lanjut')}</Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="card">
                                    <div className="row-inline" role="status">
                                        <LoaderCircle size={18} strokeWidth={1.75} className="spin" aria-hidden="true" />
                                        <span>{t('Sedang memuat dan memeriksa teks Al-Qur’an…')}</span>
                                    </div>
                                    <p className="helper-footer">
                                        {t('Hanya dilakukan sekali, saat aplikasi pertama dibuka.')}
                                    </p>
                                </div>
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <form
                            className="stack-lg"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void handleStep2();
                            }}
                        >
                            <div>
                                <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                                    {t('Langkah 2 dari 4')}
                                </p>
                                <h1 className="page-title" style={{ marginTop: 4 }}>{t('Nama guru dan lembaga')}</h1>
                                <p className="page-subtitle" style={{ marginTop: 6 }}>
                                    {t('Nama ini tertulis di rekap hafalan yang dikirim ke wali santri. Bisa diubah nanti di Pengaturan.')}
                                </p>
                            </div>
                            <Field label={t('Nama guru')} htmlFor="ob-teacher" error={fields.teacherName}>
                                <TextInput
                                    id="ob-teacher"
                                    value={teacherName}
                                    onChange={(e) => setTeacherName(e.target.value)}
                                    placeholder={t('Ust. / Ustadzah')}
                                    hasError={Boolean(fields.teacherName)}
                                    autoFocus
                                />
                            </Field>
                            <Field label={t('Nama pondok atau sekolah')} htmlFor="ob-inst" error={fields.institutionName}>
                                <TextInput
                                    id="ob-inst"
                                    value={institutionName}
                                    onChange={(e) => setInstitutionName(e.target.value)}
                                    placeholder={t('Boleh dikosongkan')}
                                    hasError={Boolean(fields.institutionName)}
                                />
                            </Field>
                            <Field
                                label={t('Zona waktu')}
                                htmlFor="onb-timezone"
                                helper={t('Menentukan jam dan tanggal hari ini di aplikasi.')}
                                error={fields.timezone}
                            >
                                <TimeZoneSelect id="onb-timezone" value={timezone} hasError={Boolean(fields.timezone)} onChange={setTimezone} />
                            </Field>
                            <Field label={t('Awal pekan')}>
                                <SegmentedControl
                                    ariaLabel={t('Awal pekan')}
                                    fullWidth
                                    size="lg"
                                    value={weekStartsOn}
                                    onChange={setWeekStartsOn}
                                    options={[
                                        { value: 'monday', label: t('Senin') },
                                        { value: 'saturday', label: t('Sabtu') },
                                        { value: 'sunday', label: t('Ahad') },
                                    ]}
                                />
                            </Field>
                            <div className="onboard-actions">
                                <Button variant="ghost" onClick={() => setStep(1)} disabled={busy}>{t('Kembali')}</Button>
                                <Button type="submit" variant="primary" disabled={busy}>
                                    {busy ? t('Menyimpan…') : t('Lanjut')}
                                </Button>
                            </div>
                        </form>
                    )}

                    {step === 3 && (
                        <form
                            className="stack-lg"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void handleStep3();
                            }}
                        >
                            <div>
                                <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                                    {t('Langkah 3 dari 4')}
                                </p>
                                <h1 className="page-title" style={{ marginTop: 4 }}>{t('Pengingat cadangan')}</h1>
                                <p className="page-subtitle" style={{ marginTop: 6 }}>
                                    {phone
                                        ? t('Semua data tersimpan di perangkat ini saja. Pilih kapan aplikasi mengingatkan Anda untuk mencadangkan data.')
                                        : t('Semua data tersimpan di komputer ini saja. Pilih kapan aplikasi mengingatkan Anda untuk mencadangkan data.')}
                                </p>
                            </div>
                            <Field label={t('Ingatkan mencadangkan setiap')}>
                                <SegmentedControl
                                    ariaLabel={t('Pengingat cadangan')}
                                    fullWidth
                                    size="lg"
                                    value={backupReminderDays}
                                    onChange={setBackupReminderDays}
                                    options={[
                                        { value: '3', label: t('3 hari') },
                                        { value: '7', label: t('7 hari') },
                                        { value: 'none', label: t('Tidak') },
                                    ]}
                                />
                            </Field>
                            <InfoBanner>
                                {t('Anda membuat kata sandi saat mencadangkan data. Aplikasi tidak menyimpannya, jadi catat di tempat aman.')}
                            </InfoBanner>
                            <div className="onboard-actions">
                                <Button variant="ghost" onClick={() => setStep(2)} disabled={busy}>{t('Kembali')}</Button>
                                <Button type="submit" variant="primary" disabled={busy}>
                                    {busy ? t('Menyimpan…') : t('Lanjut')}
                                </Button>
                            </div>
                        </form>
                    )}

                    {step === 4 && (
                        <form
                            className="stack-lg"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void handleFinish();
                            }}
                        >
                            <div>
                                <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                                    {t('Langkah 4 dari 4')}
                                </p>
                                <h1 className="page-title" style={{ marginTop: 4 }}>{t('Halaqah pertama')}</h1>
                                <p className="page-subtitle" style={{ marginTop: 6 }}>
                                    {t('Isian di bawah boleh dikosongkan bila Anda ingin menambahkannya nanti.')}
                                </p>
                            </div>
                            <Field label={t('Nama halaqah')} htmlFor="ob-group" error={fields.name}>
                                <TextInput
                                    id="ob-group"
                                    value={groupName}
                                    onChange={(e) => setGroupName(e.target.value)}
                                    placeholder={t('Mis. Halaqah 1 atau Halaqah Subuh')}
                                    autoFocus
                                />
                            </Field>
                            <div className="form-grid-2">
                                <Field label={t('Nama santri pertama')} htmlFor="ob-student">
                                    <TextInput
                                        id="ob-student"
                                        value={studentName}
                                        onChange={(e) => setStudentName(e.target.value)}
                                        placeholder={t('Sesuai buku induk')}
                                    />
                                </Field>
                                <Field label={t('Kode santri')} htmlFor="ob-code" error={fields.code}>
                                    <TextInput
                                        id="ob-code"
                                        value={studentCode}
                                        onChange={(e) => setStudentCode(e.target.value)}
                                        hasError={Boolean(fields.code)}
                                    />
                                </Field>
                            </div>
                            <Checkbox
                                label={t('Siapkan kriteria nilai awal (Tahfidz dasar, dapat diubah)')}
                                checked={createBasicRubric}
                                onChange={setCreateBasicRubric}
                            />
                            <div className="onboard-actions">
                                <Button variant="ghost" onClick={() => setStep(3)} disabled={busy}>{t('Kembali')}</Button>
                                <Button type="submit" variant="primary" disabled={busy}>
                                    {busy ? t('Menyiapkan…') : t('Selesai dan mulai')}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </main>
        </div>
    );
}
