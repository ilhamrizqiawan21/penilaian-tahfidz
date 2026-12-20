import { useEffect, useState } from 'react';
import {
    activity_types_list,
    assessment_create_draft,
    rubric_get,
    rubrics_list,
} from '../../api/client';
import { loadAllStudents } from '../../api/allStudents';
import type { ActivityType, RubricSummary, Student } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { describeApiError } from '../../lib/errors';
import { makeAyahKey } from '../../lib/format';
import { Button, Dialog, Field, InfoBanner, Select, TextInput } from '../../components/ui';
import { t } from '../../i18n';

export function StartAssessmentDialog({
    open,
    onClose,
    onCreated,
}: {
    open: boolean;
    onClose: () => void;
    onCreated: (assessmentId: string) => void;
}) {
    const { surahs, settings } = useApp();
    const [students, setStudents] = useState<Student[]>([]);
    const [activities, setActivities] = useState<ActivityType[]>([]);
    const [rubrics, setRubrics] = useState<RubricSummary[]>([]);

    const [studentId, setStudentId] = useState('');
    const [activityId, setActivityId] = useState('');
    const [rubricId, setRubricId] = useState('');
    const [startSurah, setStartSurah] = useState(78);
    const [startAyah, setStartAyah] = useState('1');
    const [endSurah, setEndSurah] = useState(78);
    const [endAyah, setEndAyah] = useState('40');

    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setError(null);
            setLoading(true);
            Promise.all([
                loadAllStudents({ includeArchived: false }),
                activity_types_list({ includeArchived: false }),
                rubrics_list({ includeArchived: false }),
            ])
                .then(([st, ac, rb]) => {
                    setStudents(st);
                    setActivities(ac);
                    const publishedRubrics = rb.filter((r) => r.hasPublished);
                    setRubrics(publishedRubrics);
                    setStudentId(st[0]?.id ?? '');
                    setActivityId(
                        settings?.defaultActivityTypeId && ac.some((x) => x.id === settings.defaultActivityTypeId)
                            ? settings.defaultActivityTypeId
                            : ac[0]?.id ?? '',
                    );
                    setRubricId(
                        settings?.defaultRubricId && publishedRubrics.some((x) => x.id === settings.defaultRubricId)
                            ? settings.defaultRubricId
                            : publishedRubrics[0]?.id ?? '',
                    );
                })
                .catch((err) => setError(describeApiError(err).message))
                .finally(() => setLoading(false));
        }, 0);
        return () => window.clearTimeout(timer);
    }, [open, settings?.defaultActivityTypeId, settings?.defaultRubricId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!studentId || !activityId || !rubricId) {
            setError(t('Pilih santri, kegiatan, dan kriteria nilai terlebih dahulu.'));
            return;
        }
        const sNum = Number(startAyah);
        const eNum = Number(endAyah);
        if (!Number.isInteger(sNum) || sNum < 1 || !Number.isInteger(eNum) || eNum < 1) {
            setError(t('Isi nomor ayat yang sah.'));
            return;
        }

        setBusy(true);
        try {
            const rubric = await rubric_get({ id: rubricId });
            const published = rubric.versions.find((v) => v.status === 'published');
            if (!published) {
                setError(t('Kriteria nilai ini belum diterbitkan. Terbitkan dulu di menu Kriteria nilai.'));
                setBusy(false);
                return;
            }
            const created = await assessment_create_draft({
                studentId,
                activityTypeId: activityId,
                rubricVersionId: published.id,
                planned: [{ start: makeAyahKey(startSurah, sNum), end: makeAyahKey(endSurah, eNum) }],
            });
            onCreated(created.id);
            onClose();
        } catch (err) {
            setError(describeApiError(err).message);
        } finally {
            setBusy(false);
        }
    };

    const endMeta = surahs.find((s) => s.number === endSurah);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            closeDisabled={busy}
            title={t('Mulai penilaian')}
            maxWidth={460}
            actions={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>{t('Batal')}</Button>
                    <Button
                        type="submit"
                        form="start-assessment-form"
                        variant="primary"
                        disabled={busy || loading || students.length === 0 || activities.length === 0 || rubrics.length === 0}
                    >
                        {busy ? t('Membuka…') : t('Buka lembar penilaian')}
                    </Button>
                </>
            }
        >
            <form id="start-assessment-form" className="stack-md" onSubmit={(e) => void handleSubmit(e)}>
                {error && <InfoBanner tone="error">{error}</InfoBanner>}
                {!loading && rubrics.length === 0 && (
                    <InfoBanner tone="warning">
                        {t('Belum ada kriteria nilai yang diterbitkan. Buat dan terbitkan dulu di menu Kriteria nilai.')}
                    </InfoBanner>
                )}
                <Field label={t('Santri')} htmlFor="as-student">
                    <Select id="as-student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                        {students.map((s) => (
                            <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                        ))}
                    </Select>
                </Field>
                <div className="form-grid-2">
                    <Field label={t('Kegiatan')} htmlFor="as-activity">
                        <Select id="as-activity" value={activityId} onChange={(e) => setActivityId(e.target.value)}>
                            {activities.map((a) => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={t('Kriteria nilai')} htmlFor="as-rubric">
                        <Select id="as-rubric" value={rubricId} onChange={(e) => setRubricId(e.target.value)}>
                            {rubrics.map((r) => (
                                <option key={r.id} value={r.id}>{r.name}</option>
                            ))}
                        </Select>
                    </Field>
                </div>
                <Field label={t('Dari ayat')}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 84px', gap: 8 }}>
                        <Select
                            aria-label={t('Surah mulai')}
                            value={startSurah}
                            onChange={(e) => {
                                const n = Number(e.target.value);
                                setStartSurah(n);
                                setEndSurah(n);
                                const m = surahs.find((x) => x.number === n);
                                setStartAyah('1');
                                setEndAyah(String(m?.ayahCount ?? 1));
                            }}
                        >
                            {surahs.map((s) => (
                                <option key={s.number} value={s.number}>{s.number}. {s.nameLocal}</option>
                            ))}
                        </Select>
                        <TextInput
                            aria-label={t('Ayat mulai')}
                            className="tnum"
                            inputMode="numeric"
                            value={startAyah}
                            onChange={(e) => setStartAyah(e.target.value.replace(/\D/g, ''))}
                        />
                    </div>
                </Field>
                <Field label={t('Sampai ayat')} right={endMeta ? t('{0} ayat', endMeta.ayahCount) : undefined}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 84px', gap: 8 }}>
                        <Select
                            aria-label={t('Surah selesai')}
                            value={endSurah}
                            onChange={(e) => setEndSurah(Number(e.target.value))}
                        >
                            {surahs.map((s) => (
                                <option key={s.number} value={s.number}>{s.number}. {s.nameLocal}</option>
                            ))}
                        </Select>
                        <TextInput
                            aria-label={t('Ayat selesai')}
                            className="tnum"
                            inputMode="numeric"
                            value={endAyah}
                            onChange={(e) => setEndAyah(e.target.value.replace(/\D/g, ''))}
                        />
                    </div>
                </Field>
            </form>
        </Dialog>
    );
}
