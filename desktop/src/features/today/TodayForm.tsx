import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { BookOpen, Mic, Repeat, Target } from 'lucide-react';
import { quran_range_summary, recitation_log_create, recitation_next_start } from '../../api/client';
import type { FluencyLevel, RecitationKind, RangeSummary, SurahInfo, TodayBoard } from '../../api/types';
import { createUlid } from '../../lib/ulid';
import { describeApiError } from '../../lib/errors';
import { formatApproxPages, formatDayMonth, formatDecimal, makeAyahKey, parseAyahKey } from '../../lib/format';
import { Button, Field, InfoBanner, SegmentedControl, Select, Stepper, Textarea, TextInput } from '../../components/ui';
import { VoidRecitationDialog } from './VoidRecitationDialog';
import { msg, t, translateMessage } from '../../i18n';

const KIND_LABEL: Record<RecitationKind, string> = { ziyadah: msg('Ziyadah'), murajaah: msg('Murajaah'), tasmi: msg('Tasmi’') };

export type TodayFormHandle = {
    setKind: (kind: RecitationKind) => void;
    setFluencyByIndex: (idx: number) => void;
    incrementMistake: () => void;
    decrementMistake: () => void;
    submit: (advanceNext: boolean) => void;
};

type Props = {
    row: TodayBoard['rows'][number];
    date: string;
    surahs: SurahInfo[];
    fluencyLevels: FluencyLevel[];
    onSaved: (studentId: string, advanceNext: boolean) => void;
    /** Dipanggil setelah setoran dibatalkan agar papan dimuat ulang. */
    onChanged: () => void;
};

export const TodayForm = forwardRef<TodayFormHandle, Props>(function TodayForm(
    { row, date, surahs, fluencyLevels, onSaved, onChanged },
    ref,
) {
    const activeFluency = fluencyLevels.filter((f) => !f.archived).sort((a, b) => a.sortOrder - b.sortOrder);

    const [kind, setKind] = useState<RecitationKind>('ziyadah');
    const [startSurah, setStartSurah] = useState<number>(1);
    const [startAyah, setStartAyah] = useState<string>('1');
    const [endSurah, setEndSurah] = useState<number>(1);
    const [endAyah, setEndAyah] = useState<string>('1');
    const [fluencyId, setFluencyId] = useState<string>(activeFluency[0]?.id ?? '');
    const [mistakes, setMistakes] = useState<number>(0);
    const [notes, setNotes] = useState<string>('');
    const [nextHint, setNextHint] = useState<string | null>(null);
    const [voidTarget, setVoidTarget] = useState<{ id: string; label: string } | null>(null);
    const [summary, setSummary] = useState<RangeSummary | null>(null);
    const [rangeError, setRangeError] = useState<string | null>(null);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [feedback, setFeedback] = useState<string | null>(null);

    // ULID dibuat sekali per percobaan dan dipakai ulang saat mencoba lagi
    const pendingRequestId = useRef<string | null>(null);
    const endAyahRef = useRef<HTMLInputElement>(null);

    const rootRef = useRef<HTMLElement>(null);

    // Di ponsel pesan ada di atas formulir, jadi gulir ke sana setelah menyimpan.
    useEffect(() => {
        if (error || feedback) rootRef.current?.scrollIntoView({ block: 'start' });
    }, [error, feedback]);

    const resetAttemptId = () => {
        pendingRequestId.current = null;
    };

    // Reset form ketika santri berganti
    useEffect(() => {
        setKind('ziyadah');
        setFluencyId(activeFluency[0]?.id ?? '');
        setMistakes(0);
        setNotes('');
        setError(null);
        setFieldErrors({});
        setFeedback(null);
        resetAttemptId();

        const initial = parseAyahKey(row.nextStart) ?? parseAyahKey(row.lastZiyadah?.range.end);
        if (initial) {
            setStartSurah(initial.surah);
            setStartAyah(String(initial.ayah));
            setEndSurah(initial.surah);
            setEndAyah(String(initial.ayah));
        } else {
            const firstSurah = surahs[0]?.number ?? 1;
            setStartSurah(firstSurah);
            setStartAyah('1');
            setEndSurah(firstSurah);
            setEndAyah('1');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [row.student.id]);

    // Ambil saran ayat mulai dari backend saat jenis setoran berubah
    useEffect(() => {
        let cancelled = false;
        recitation_next_start({ studentId: row.student.id, kind })
            .then((res) => {
                if (cancelled) return;
                setNextHint(res.reason || null);
                const parsed = parseAyahKey(res.start);
                if (parsed) {
                    setStartSurah(parsed.surah);
                    setStartAyah(String(parsed.ayah));
                    setEndSurah(parsed.surah);
                    setEndAyah(String(parsed.ayah));
                }
            })
            .catch(() => {
                if (!cancelled) setNextHint(null);
            });
        return () => {
            cancelled = true;
        };
    }, [row.student.id, kind]);

    // Pratinjau rentang ayat dari backend
    useEffect(() => {
        const sNum = Number(startAyah);
        const eNum = Number(endAyah);
        if (!Number.isInteger(sNum) || sNum < 1 || !Number.isInteger(eNum) || eNum < 1) {
            setSummary(null);
            setRangeError(t('Nomor ayat harus berupa bilangan bulat positif.'));
            return;
        }
        const sMeta = surahs.find((s) => s.number === startSurah);
        const eMeta = surahs.find((s) => s.number === endSurah);
        if (sMeta && sNum > sMeta.ayahCount) {
            setSummary(null);
            setRangeError(t('Ayat {0} hanya sampai {1}.', sMeta.nameLocal, sMeta.ayahCount));
            return;
        }
        if (eMeta && eNum > eMeta.ayahCount) {
            setSummary(null);
            setRangeError(t('Ayat {0} hanya sampai {1}.', eMeta.nameLocal, eMeta.ayahCount));
            return;
        }

        let cancelled = false;
        const timer = window.setTimeout(async () => {
            try {
                const res = await quran_range_summary({
                    ranges: [{ start: makeAyahKey(startSurah, sNum), end: makeAyahKey(endSurah, eNum) }],
                });
                if (!cancelled) {
                    setSummary(res);
                    setRangeError(null);
                }
            } catch (err) {
                if (!cancelled) {
                    setSummary(null);
                    setRangeError(describeApiError(err).message);
                }
            }
        }, 180);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [startSurah, startAyah, endSurah, endAyah, surahs]);

    const handleSubmit = async (advanceNext: boolean) => {
        if (saving) return;
        setError(null);
        setFieldErrors({});
        setFeedback(null);

        const sNum = Number(startAyah);
        const eNum = Number(endAyah);
        if (!Number.isInteger(sNum) || sNum < 1 || !Number.isInteger(eNum) || eNum < 1) {
            setFieldErrors({ range: t('Isi nomor ayat yang sah.') });
            return;
        }

        if (!pendingRequestId.current) {
            pendingRequestId.current = createUlid();
        }
        const clientRequestId = pendingRequestId.current;

        setSaving(true);
        try {
            await recitation_log_create({
                clientRequestId,
                studentId: row.student.id,
                kind,
                loggedOn: date,
                range: {
                    start: makeAyahKey(startSurah, sNum),
                    end: makeAyahKey(endSurah, eNum),
                },
                fluencyLevelId: fluencyId || null,
                mistakeCount: mistakes,
                notes: notes.trim() || null,
            });
            pendingRequestId.current = null;
            setFeedback(t('Setoran tersimpan.'));
            setNotes('');
            setMistakes(0);
            onSaved(row.student.id, advanceNext);
        } catch (err) {
            const adv = describeApiError(err);
            setError(adv.message);
            if (adv.fields) setFieldErrors(adv.fields);
            // Pertahankan pendingRequestId agar retry tidak menggandakan setoran
        } finally {
            setSaving(false);
        }
    };

    useImperativeHandle(ref, () => ({
        setKind: (k) => {
            resetAttemptId();
            setKind(k);
        },
        setFluencyByIndex: (idx) => {
            const target = activeFluency[idx];
            if (target) {
                resetAttemptId();
                setFluencyId(target.id);
            }
        },
        incrementMistake: () => {
            resetAttemptId();
            setMistakes((m) => Math.min(99, m + 1));
        },
        decrementMistake: () => {
            resetAttemptId();
            setMistakes((m) => Math.max(0, m - 1));
        },
        submit: (advanceNext) => {
            void handleSubmit(advanceNext);
        },
    }));

    const startSurahMeta = surahs.find((s) => s.number === startSurah);
    const endSurahMeta = surahs.find((s) => s.number === endSurah);
    const activeTodayLogs = row.todayLogs.filter((l) => !l.voided);
    const primaryTarget = row.targets.find((t) => t.target.kind === 'ziyadah') ?? row.targets[0];
    const lastLogged = row.lastZiyadah
        ? t('Setoran terakhir {0}', formatDayMonth(row.lastZiyadah.loggedOn, date))
        : t('Belum ada riwayat ziyadah');

    const helperText = rangeError
        ? undefined
        : summary
            ? t('{0} ayat · {1}', summary.ayahCount, formatApproxPages(summary.pageCount))
            : nextHint ? translateMessage(nextHint) : undefined;

    return (
        <aside ref={rootRef} className="card today-form-card" aria-label={t('Formulir setoran {0}', row.student.name)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <h2 style={{ fontSize: 16, fontWeight: 600 }}>{row.student.name}</h2>
                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }} className="tnum">
                    {row.student.code} · {lastLogged}
                </p>
                {primaryTarget && (
                    <p className="row-inline tnum" style={{ fontSize: 12, gap: 6, marginTop: 4 }}>
                        <Target size={15} strokeWidth={1.75} style={{ color: 'var(--chart-5)', flexShrink: 0 }} aria-hidden="true" />
                        <span style={{ color: 'var(--muted-foreground)' }}>
                            {t('Target')} {primaryTarget.target.period === 'week' ? t('pekan ini') : t('hari ini')}
                        </span>
                        <span style={{ fontWeight: 600 }}>
                            {primaryTarget.target.kind === 'ziyadah' ? t('Ziyadah') : t('Murajaah')}{' '}
                            {formatDecimal(primaryTarget.achieved, { trimZeros: true })} {t('dari')}{' '}
                            {formatDecimal(primaryTarget.target.amount, { trimZeros: true })}{' '}
                            {primaryTarget.target.unit === 'ayah' ? t('ayat') : t('hlm')}
                        </span>
                    </p>
                )}
            </div>

            {activeTodayLogs.length > 0 && (
                <div className="today-logged">
                    <span className="today-logged-title">{t('Sudah dicatat pada tanggal ini')}</span>
                    {activeTodayLogs.map((l) => {
                        const label = `${t(KIND_LABEL[l.kind])} · ${l.summary.label}`;
                        return (
                            <div key={l.id} className="today-logged-row">
                                <span className="tnum">{label}</span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setVoidTarget({ id: l.id, label: `${label}, ${formatDayMonth(l.loggedOn)}` })}
                                >
                                    {t('Batalkan')}
                                </Button>
                            </div>
                        );
                    })}
                </div>
            )}

            {error && (
                <InfoBanner tone="error">
                    {error}
                </InfoBanner>
            )}
            {feedback && (
                <InfoBanner>
                    {feedback}
                </InfoBanner>
            )}

            <Field label={t('Jenis setoran')}>
                <SegmentedControl
                    ariaLabel={t('Jenis setoran')}
                    size="lg"
                    fullWidth
                    value={kind}
                    onChange={(k) => {
                        resetAttemptId();
                        setKind(k);
                    }}
                    options={[
                        { value: 'ziyadah', label: t('Ziyadah'), icon: <BookOpen size={15} strokeWidth={1.75} style={{ color: 'var(--chart-1)' }} aria-hidden="true" /> },
                        { value: 'murajaah', label: t('Murajaah'), icon: <Repeat size={15} strokeWidth={1.75} style={{ color: 'var(--chart-2)' }} aria-hidden="true" /> },
                        { value: 'tasmi', label: t('Tasmi’'), icon: <Mic size={15} strokeWidth={1.75} style={{ color: 'var(--chart-3)' }} aria-hidden="true" /> },
                    ]}
                />
            </Field>

            <Field
                label={t('Dari ayat')}
                right={startSurahMeta ? t('{0} ayat', startSurahMeta.ayahCount) : undefined}
                error={fieldErrors['range.start']}
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 92px', gap: 8 }}>
                    <Select
                        aria-label={t('Surah mulai')}
                        value={startSurah}
                        onChange={(e) => {
                            const next = Number(e.target.value);
                            resetAttemptId();
                            setStartSurah(next);
                            setEndSurah(next);
                            setStartAyah('1');
                            setEndAyah('1');
                        }}
                    >
                        {surahs.map((s) => (
                            <option key={s.number} value={s.number}>
                                {s.number}. {s.nameLocal}
                            </option>
                        ))}
                    </Select>
                    <TextInput
                        aria-label={t('Ayat mulai')}
                        inputMode="numeric"
                        className="tnum"
                        value={startAyah}
                        onChange={(e) => {
                            resetAttemptId();
                            setStartAyah(e.target.value.replace(/\D/g, ''));
                        }}
                        trailing={startSurahMeta ? `/ ${startSurahMeta.ayahCount}` : undefined}
                    />
                </div>
            </Field>

            <Field
                label={t('Sampai ayat')}
                right={startSurahMeta ? t('dari {0} {1}', startSurahMeta.nameLocal, startAyah || '1') : undefined}
                helper={helperText}
                error={rangeError ?? fieldErrors.range ?? fieldErrors['range.end']}
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 92px', gap: 8 }}>
                    <Select
                        aria-label={t('Surah selesai')}
                        value={endSurah}
                        onChange={(e) => {
                            resetAttemptId();
                            setEndSurah(Number(e.target.value));
                        }}
                    >
                        {surahs.map((s) => (
                            <option key={s.number} value={s.number}>
                                {s.number}. {s.nameLocal}
                            </option>
                        ))}
                    </Select>
                    <TextInput
                        ref={endAyahRef}
                        aria-label={t('Ayat selesai')}
                        inputMode="numeric"
                        className="tnum"
                        value={endAyah}
                        hasError={Boolean(rangeError || fieldErrors['range.end'])}
                        onChange={(e) => {
                            resetAttemptId();
                            setEndAyah(e.target.value.replace(/\D/g, ''));
                        }}
                        trailing={endSurahMeta ? `/ ${endSurahMeta.ayahCount}` : undefined}
                    />
                </div>
            </Field>

            {activeFluency.length > 0 && (
                <Field label={t('Kelancaran')}>
                    <SegmentedControl
                        ariaLabel={t('Kelancaran')}
                        size="lg"
                        fullWidth
                        value={fluencyId}
                        onChange={(id) => {
                            resetAttemptId();
                            setFluencyId(id);
                        }}
                        options={activeFluency.slice(0, 3).map((fl) => ({
                            value: fl.id,
                            label: fl.name,
                        }))}
                    />
                </Field>
            )}

            <Field label={t('Jumlah salah')}>
                <Stepper
                    value={mistakes}
                    min={0}
                    max={99}
                    decrementLabel={t('Kurangi jumlah salah')}
                    incrementLabel={t('Tambah jumlah salah')}
                    onChange={(v) => {
                        resetAttemptId();
                        setMistakes(v);
                    }}
                />
            </Field>

            <Field label={t('Catatan')} htmlFor="today-notes">
                <Textarea
                    id="today-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => {
                        resetAttemptId();
                        setNotes(e.target.value);
                    }}
                    placeholder={t('Catatan untuk wali santri (boleh kosong)')}
                />
            </Field>

            <div className="today-actions">
                <Button
                    variant="primary"
                    fullWidth
                    disabled={saving || Boolean(rangeError)}
                    onClick={() => void handleSubmit(true)}
                >
                    {saving ? t('Menyimpan…') : t('Simpan & lanjut')}
                </Button>
                <Button
                    variant="secondary"
                    disabled={saving || Boolean(rangeError)}
                    onClick={() => void handleSubmit(false)}
                >
                    {t('Simpan')}
                </Button>
            </div>

            <VoidRecitationDialog
                open={voidTarget !== null}
                onClose={() => setVoidTarget(null)}
                logId={voidTarget?.id ?? ''}
                studentName={row.student.name}
                detailLabel={voidTarget?.label ?? ''}
                onVoided={onChanged}
            />
        </aside>
    );
});
