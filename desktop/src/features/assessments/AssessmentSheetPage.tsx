import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
    assessment_cancel,
    assessment_finalize,
    assessment_get,
    assessment_save_draft,
    assessment_work,
    record_revise,
} from '../../api/client';
import type { Annotation, AssessmentResult, AssessmentWork, ScoreResultDto } from '../../api/types';
import { useApp } from '../../state/AppContext';
import { AppShell } from '../../components/layout/AppShell';
import {
    Button,
    Card,
    Dialog,
    ErrorState,
    Field,
    IconButton,
    InfoBanner,
    PageHeader,
    SaveIndicator,
    SkeletonRows,
    Textarea,
} from '../../components/ui';
import { describeApiError } from '../../lib/errors';
import { QURAN_SOURCE } from '../../lib/quranSource';
import { formatDate, formatTime } from '../../lib/format';
import { flushDraftBeforeFinalize, initialSaveState, saveStateReducer } from '../../lib/saveState';
import { createUlid } from '../../lib/ulid';
import { useLeaveGuard } from '../../lib/useLeaveGuard';
import { AssessmentScorePanel } from './AssessmentScorePanel';
import { useAyahPages } from './useAyahPages';
import { VoidRecordDialog } from './VoidRecordDialog';
import { splitOpening } from '../../lib/quranText';
import { MistakeMenu } from './MistakeMenu';

type MarkTarget = { anchor: HTMLElement; ayahKey: string; wordId: string | null; title: string };

export function AssessmentSheetPage() {
    const { assessmentId = '' } = useParams();
    const navigate = useNavigate();
    const { settings, saveSettings } = useApp();

    const [mode, setMode] = useState<'loading' | 'draft' | 'final' | 'error'>('loading');
    const [work, setWork] = useState<AssessmentWork | null>(null);
    const [finalResult, setFinalResult] = useState<AssessmentResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    const { ayahs, hasMore, loadingMore, moreError, openRange, loadMore } = useAyahPages();
    const [direct, setDirect] = useState<Record<string, string>>({});
    const [notes, setNotes] = useState('');
    const [annotations, setAnnotations] = useState<Annotation[]>([]);
    const [preview, setPreview] = useState<ScoreResultDto | null>(null);
    const [, setLockVersion] = useState(0);
    const [markTarget, setMarkTarget] = useState<MarkTarget | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [conflictCurrent, setConflictCurrent] = useState<AssessmentWork | null>(null);
    const [conflictDialogOpen, setConflictDialogOpen] = useState(false);

    const [saveStatus, dispatchSave] = useReducer(saveStateReducer, initialSaveState);
    const dirtyRef = useRef(false);
    const savingPromiseRef = useRef<Promise<number | null> | null>(null);
    const lockVersionRef = useRef(0);
    const notesRef = useRef('');
    const directRef = useRef<Record<string, string>>({});
    const annotationsRef = useRef<Annotation[]>([]);
    const discardRef = useRef(false);
    const performSaveRef = useRef<() => Promise<number | null>>(async () => null);

    const [cancelOpen, setCancelOpen] = useState(false);
    const [voidOpen, setVoidOpen] = useState(false);
    const [reviseOpen, setReviseOpen] = useState(false);
    const [reviseReason, setReviseReason] = useState('');
    const [actionBusy, setActionBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const applyWork = useCallback(async (w: AssessmentWork) => {
        setWork(w);
        directRef.current = w.direct;
        setDirect(w.direct);
        notesRef.current = w.notes ?? '';
        setNotes(w.notes ?? '');
        annotationsRef.current = w.annotations;
        setAnnotations(w.annotations);
        setPreview(w.preview);
        lockVersionRef.current = w.lockVersion;
        setLockVersion(w.lockVersion);
        setConflictCurrent(null);
        setFieldErrors({});
        dirtyRef.current = false;
        dispatchSave({ type: 'RESET_SAVED', at: formatTime(new Date()) });

        setMarkTarget(null);

        const range = w.actual[0] ?? w.planned[0];
        if (range) await openRange(range);
    }, [openRange]);

    const loadAssessment = useCallback(async () => {
        if (!assessmentId) return;
        setMode('loading');
        setError(null);
        try {
            const w = await assessment_work({ id: assessmentId });
            await applyWork(w);
            setMode('draft');
        } catch (err) {
            const adv = describeApiError(err);
            if (adv.code === 'invalid_state') {
                // Sudah final / superseded
                try {
                    const res = await assessment_get({ id: assessmentId });
                    setFinalResult(res);
                    const range = res.actual[0] ?? res.planned[0];
                    if (range) await openRange(range);
                    setMode('final');
                    return;
                } catch (err2) {
                    setError(describeApiError(err2).message);
                    setMode('error');
                    return;
                }
            }
            setError(adv.message);
            setMode('error');
        }
    }, [assessmentId, applyWork, openRange]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadAssessment();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadAssessment]);

    const performSave = useCallback(async (): Promise<number | null> => {
        if (!work || mode !== 'draft') return null;
        if (savingPromiseRef.current) return savingPromiseRef.current;

        const run = async (): Promise<number | null> => {
            dirtyRef.current = false;
            dispatchSave({ type: 'START_SAVE' });
            setFieldErrors({});
            try {
                const res = await assessment_save_draft({
                    id: work.id,
                    expectedRevision: lockVersionRef.current,
                    actual: work.actual.length > 0 ? work.actual : work.planned,
                    lastAyah: work.lastAyah,
                    notes: notesRef.current.trim() || null,
                    direct: directRef.current,
                    overrides: work.overrides,
                    annotations: annotationsRef.current,
                });
                lockVersionRef.current = res.lockVersion;
                setLockVersion(res.lockVersion);
                setPreview(res.preview);
                dispatchSave({ type: 'SAVE_SUCCESS', at: formatTime(new Date()), stillDirty: dirtyRef.current });
                return res.lockVersion;
            } catch (err) {
                const adv = describeApiError(err);
                if (adv.code === 'conflict') {
                    // Pertahankan isian lokal dan simpan salinan terbaru untuk dibandingkan
                    const incoming = adv.current as AssessmentWork | undefined;
                    if (incoming) setConflictCurrent(incoming);
                    dispatchSave({ type: 'SAVE_CONFLICT', message: adv.message });
                } else {
                    if (adv.fields) setFieldErrors(adv.fields);
                    dispatchSave({ type: 'SAVE_ERROR', message: adv.message });
                }
                return null;
            } finally {
                savingPromiseRef.current = null;
            }
        };

        const p = run();
        savingPromiseRef.current = p;
        return p;
    }, [work, mode]);

    useEffect(() => {
        notesRef.current = notes;
        directRef.current = direct;
        annotationsRef.current = annotations;
    }, [notes, direct, annotations]);

    useEffect(() => {
        performSaveRef.current = performSave;
    }, [performSave]);

    // Autosave debounced 600ms setiap kali ada perubahan pada draf
    useEffect(() => {
        if (mode !== 'draft' || !dirtyRef.current || saveStatus.phase === 'conflict') return;
        const timer = window.setTimeout(() => {
            void performSaveRef.current();
        }, 600);
        return () => window.clearTimeout(timer);
    }, [direct, notes, annotations, mode, saveStatus.phase]);

    // Tunggu simpan berjalan lalu simpan ulang bila guru masih mengubah isian di tengah simpan
    const flushDraft = () => flushDraftBeforeFinalize({
        getInFlight: () => savingPromiseRef.current,
        isDirty: () => dirtyRef.current,
        hasSaveError: () => saveStatus.phase === 'dirty' || saveStatus.phase === 'error',
        getCurrentRevision: () => lockVersionRef.current,
        save: () => performSaveRef.current(),
    });

    const saveFailed = saveStatus.phase === 'error' || saveStatus.phase === 'conflict';
    const leaveGuard = useLeaveGuard({
        hasUnsaved: () => mode === 'draft' && !discardRef.current
            && (dirtyRef.current || savingPromiseRef.current !== null || saveFailed),
        flush: async () => saveStatus.phase !== 'conflict' && (await flushDraft()) !== null,
    });

    const markDirty = () => {
        dirtyRef.current = true;
        dispatchSave({ type: 'CHANGE' });
    };

    const toggleMark = (ayahKey: string, wordId: string | null, ruleId: string) => {
        if (mode !== 'draft') return;
        const prev = annotationsRef.current;
        const existingIdx = prev.findIndex(
            (a) => a.active && a.ayah === ayahKey && a.wordId === wordId && a.ruleId === ruleId,
        );
        const next = existingIdx >= 0
            ? prev.map((a, i) => (i === existingIdx ? { ...a, active: false } : a))
            : [
                ...prev,
                {
                    clientEventId: createUlid(),
                    ayah: ayahKey,
                    wordId,
                    kind: 'penalty' as const,
                    ruleId,
                    note: null,
                    active: true,
                },
            ];
        annotationsRef.current = next;
        setAnnotations(next);
        markDirty();
    };

    const handleRemoveAnnotation = (clientEventId: string) => {
        const next = annotationsRef.current.map((a) => (a.clientEventId === clientEventId ? { ...a, active: false } : a));
        annotationsRef.current = next;
        setAnnotations(next);
        markDirty();
    };

    // Klik kedua pada kata yang sama menutup menu
    const openMarkMenu = (target: MarkTarget) => {
        setMarkTarget((curr) => (curr?.anchor === target.anchor ? null : target));
    };

    const handleUndoAnnotation = useCallback(() => {
        if (mode !== 'draft') return;
        const prev = annotationsRef.current;
        let updated = prev;
        for (let i = prev.length - 1; i >= 0; i--) {
            if (prev[i].active) {
                updated = prev.map((a, idx) => (idx === i ? { ...a, active: false } : a));
                break;
            }
        }
        annotationsRef.current = updated;
        setAnnotations(updated);
        markDirty();
    }, [mode]);

    // Ctrl+Z untuk membatalkan tanda kesalahan terakhir
    useEffect(() => {
        if (mode !== 'draft') return;
        const onKey = (e: KeyboardEvent) => {
            const tag = (e.target instanceof HTMLElement ? e.target.tagName : '').toUpperCase();
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                handleUndoAnnotation();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [mode, handleUndoAnnotation]);

    const handleFinalize = async () => {
        if (!work || actionBusy) return;
        setActionError(null);
        setActionBusy(true);
        try {
            const rev = await flushDraft();
            if (rev === null) {
                setActionError('Simpan draf belum berhasil. Perbaiki dulu sebelum menyimpan nilai.');
                return;
            }

            const result = await assessment_finalize({ id: work.id, expectedRevision: rev });
            setFinalResult(result);
            setWork(null);
            setMode('final');
        } catch (err) {
            const adv = describeApiError(err);
            setActionError(adv.message);
            if (adv.code === 'conflict') {
                const incoming = adv.current as AssessmentWork | undefined;
                if (incoming) setConflictCurrent(incoming);
                dispatchSave({ type: 'SAVE_CONFLICT', message: adv.message });
            }
        } finally {
            setActionBusy(false);
        }
    };

    const handleCancelDraft = async () => {
        if (!work) return;
        setActionBusy(true);
        setActionError(null);
        try {
            await assessment_cancel({ id: work.id });
            setCancelOpen(false);
            discardRef.current = true;
            navigate('/assessments');
        } catch (err) {
            setActionError(describeApiError(err).message);
        } finally {
            setActionBusy(false);
        }
    };

    const handleRevise = async () => {
        if (!finalResult || !reviseReason.trim()) return;
        setActionBusy(true);
        setActionError(null);
        try {
            const created = await record_revise({ recordId: finalResult.recordId, reason: reviseReason.trim() });
            setReviseOpen(false);
            navigate(`/assessments/${created.id}`);
        } catch (err) {
            setActionError(describeApiError(err).message);
        } finally {
            setActionBusy(false);
        }
    };

    const criteria = work?.rubric.criteria ?? [];
    const canMark = mode === 'draft' && criteria.some((c) => c.rules.length > 0);
    const hasDirect = criteria.some((c) => c.method === 'direct');

    const wordTexts = useMemo(
        () => new Map(ayahs.flatMap((a) => a.words.map((w) => [w.id, w.text] as const))),
        [ayahs],
    );

    const markedMap = useMemo(() => {
        const list = mode === 'draft' ? annotations : (finalResult?.annotations ?? []);
        const map = new Map<string, Annotation[]>();
        for (const a of list) {
            if (!a.active) continue;
            const k = `${a.ayah}|${a.wordId ?? ''}`;
            map.set(k, [...(map.get(k) ?? []), a]);
        }
        return map;
    }, [mode, annotations, finalResult]);

    const ruleNames = (marks: Annotation[]) => {
        const rules = (work ?? finalResult)?.rubric.criteria.flatMap((c) => c.rules) ?? [];
        return marks.map((m) => rules.find((r) => r.id === m.ruleId)?.name ?? m.note ?? 'Catatan').join(', ');
    };

    const quranSize = settings?.quranFontSize ?? 28;
    const changeFontSize = (delta: number) => {
        const next = Math.min(40, Math.max(22, quranSize + delta));
        void saveSettings({ quranFontSize: next });
    };

    const studentName = work?.student.name ?? finalResult?.student.name ?? 'Penilaian';
    const metaLine = work
        ? `${work.activity.name} · ${work.rubric.name} (versi ${work.rubric.version})`
        : finalResult
            ? `${finalResult.activity.name} · ${finalResult.rubric.name} (versi ${finalResult.rubric.version}) · selesai ${formatDate(finalResult.finalizedAt)}`
            : '';

    return (
        <AppShell
            crumbs={[
                { label: 'Halaqah' },
                { label: 'Penilaian', to: '/assessments' },
                { label: studentName },
            ]}
            showGroupPicker={false}
        >
            {mode === 'loading' && (
                <section className="card card-flush">
                    <SkeletonRows count={8} label="Memuat lembar penilaian…" />
                </section>
            )}

            {mode === 'error' && (
                <ErrorState
                    title="Lembar penilaian gagal dimuat"
                    message={error ?? 'Terjadi kesalahan.'}
                    onRetry={() => void loadAssessment()}
                />
            )}

            {(mode === 'draft' || mode === 'final') && (work || finalResult) && (
                <>
                    <PageHeader
                        backTo="/assessments"
                        backLabel="Penilaian"
                        title={`Penilaian · ${studentName}`}
                        subtitle={metaLine}
                        actions={
                            mode === 'draft' ? (
                                <>
                                    <SaveIndicator
                                        status={saveStatus}
                                        onRetry={() => void performSaveRef.current()}
                                        onCompare={() => setConflictDialogOpen(true)}
                                    />
                                    <Button variant="ghost" onClick={() => setCancelOpen(true)} disabled={actionBusy}>
                                        Batalkan
                                    </Button>
                                    <Button
                                        variant="primary"
                                        disabled={actionBusy || saveStatus.phase === 'conflict'}
                                        onClick={() => void handleFinalize()}
                                    >
                                        {actionBusy ? 'Menyimpan…' : 'Selesai dan simpan nilai'}
                                    </Button>
                                </>
                            ) : finalResult && !finalResult.voided ? (
                                <>
                                    <Button variant="secondary" onClick={() => setReviseOpen(true)}>
                                        Ubah nilai (revisi)
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        onClick={() => setVoidOpen(true)}
                                    >
                                        Batalkan nilai
                                    </Button>
                                </>
                            ) : null
                        }
                    />

                    {actionError && <InfoBanner tone="error">{actionError}</InfoBanner>}
                    {finalResult?.voided && (
                        <InfoBanner tone="warning">
                            Nilai ini telah dibatalkan. Alasan: {finalResult.voidReason || '—'}
                        </InfoBanner>
                    )}
                    {saveStatus.phase === 'conflict' && (
                        <InfoBanner tone="warning">
                            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                                <span>
                                    Draf diubah di tempat lain. Isian lokal Anda tetap aman dan tidak ditimpa.
                                </span>
                                <Button variant="secondary" size="sm" onClick={() => setConflictDialogOpen(true)}>
                                    Bandingkan dan muat ulang
                                </Button>
                            </div>
                        </InfoBanner>
                    )}

                    <div className="split-assessment">
                        <section className="card" aria-label="Lembar ayat" style={{ gap: 12 }}>
                            <div className="toolbar" style={{ paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                                {mode === 'draft' ? (
                                    <div className="sheet-guide">
                                        <strong>
                                            {canMark ? 'Klik kata yang salah, lalu pilih kesalahannya' : 'Isi nilai di panel kanan'}
                                        </strong>
                                        <span>
                                            {canMark && 'Nilai berkurang otomatis. Untuk kesalahan satu ayat, klik nomor ayatnya. '}
                                            {canMark && (hasDirect
                                                ? 'Kriteria tanpa daftar kesalahan diisi di panel kanan.'
                                                : 'Bila bacaan benar semua, langsung simpan.')}
                                        </span>
                                    </div>
                                ) : (
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>Teks ayat penilaian</span>
                                )}
                                <div className="row-inline" style={{ gap: 6 }}>
                                    {canMark && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            icon={<RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />}
                                            title="Batalkan tanda terakhir (Ctrl+Z)"
                                            disabled={!annotations.some((a) => a.active)}
                                            onClick={handleUndoAnnotation}
                                        >
                                            Urungkan
                                        </Button>
                                    )}
                                    <IconButton label="Perkecil huruf Arab" onClick={() => changeFontSize(-2)} disabled={quranSize <= 22}>
                                        <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                    <span className="tnum" style={{ fontSize: 13, color: 'var(--muted-foreground)', minWidth: 24, textAlign: 'center' }}>
                                        {quranSize}
                                    </span>
                                    <IconButton label="Perbesar huruf Arab" onClick={() => changeFontSize(2)} disabled={quranSize >= 40}>
                                        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
                                    </IconButton>
                                </div>
                            </div>

                            <div>
                                {ayahs.map((ayah) => {
                                    const ayahMarks = markedMap.get(`${ayah.key}|`) ?? [];
                                    const { opening, body } = splitOpening(ayah.words);
                                    return (
                                        <div key={ayah.key} className="ayah-block" lang="ar" dir="rtl">
                                            {opening && <div className="surah-opening">{opening}</div>}
                                            <div className="ayah-flow">
                                                {body.map((w) => {
                                                    const wMarks = markedMap.get(`${ayah.key}|${w.id}`) ?? [];
                                                    return (
                                                        <button
                                                            key={w.id}
                                                            type="button"
                                                            disabled={!canMark}
                                                            className={wMarks.length > 0 ? 'word-token is-marked' : 'word-token'}
                                                            onClick={(e) => openMarkMenu({
                                                                anchor: e.currentTarget, ayahKey: ayah.key, wordId: w.id, title: w.text,
                                                            })}
                                                            aria-haspopup="menu"
                                                            aria-expanded={markTarget?.ayahKey === ayah.key && markTarget.wordId === w.id}
                                                            title={wMarks.length > 0 ? ruleNames(wMarks) : undefined}
                                                        >
                                                            {w.text}
                                                        </button>
                                                    );
                                                })}
                                                <button
                                                    type="button"
                                                    disabled={!canMark}
                                                    className={ayahMarks.length > 0 ? 'ayah-marker is-marked' : 'ayah-marker'}
                                                    onClick={(e) => openMarkMenu({
                                                        anchor: e.currentTarget, ayahKey: ayah.key, wordId: null, title: `Ayat ${ayah.number}`,
                                                    })}
                                                    aria-haspopup="menu"
                                                    aria-expanded={markTarget?.ayahKey === ayah.key && markTarget.wordId === null}
                                                    aria-label={`Ayat ${ayah.number}`}
                                                    title={ayahMarks.length > 0 ? ruleNames(ayahMarks) : undefined}
                                                >
                                                    {ayah.number}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {moreError && <InfoBanner tone="error">{moreError}</InfoBanner>}
                            {hasMore && (
                                <div style={{ display: 'flex', justifyContent: 'center' }}>
                                    <Button variant="secondary" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                                        {loadingMore ? 'Memuat…' : 'Muat ayat berikutnya'}
                                    </Button>
                                </div>
                            )}

                            <p style={{ fontSize: 11, color: 'var(--muted-foreground)', textAlign: 'center', paddingTop: 8 }}>
                                {QURAN_SOURCE}
                            </p>
                        </section>

                        <div className="stack-lg">
                            {mode === 'draft' && work && preview && (
                                <>
                                    <AssessmentScorePanel
                                        work={{ rubric: work.rubric, annotations }}
                                        wordTexts={wordTexts}
                                        onRemoveAnnotation={handleRemoveAnnotation}
                                        preview={preview}
                                        direct={direct}
                                        fieldErrors={fieldErrors}
                                        onDirectChange={(cid, val) => {
                                            const next = { ...directRef.current, [cid]: val };
                                            directRef.current = next;
                                            setDirect(next);
                                            markDirty();
                                        }}
                                    />
                                    <Card compact>
                                        <Field label="Catatan penilaian" htmlFor="assessment-notes-input">
                                            <Textarea
                                                id="assessment-notes-input"
                                                rows={3}
                                                value={notes}
                                                onChange={(e) => {
                                                    notesRef.current = e.target.value;
                                                    setNotes(e.target.value);
                                                    markDirty();
                                                }}
                                                placeholder="Catatan untuk wali atau tindak lanjut (boleh kosong)"
                                            />
                                        </Field>
                                    </Card>
                                </>
                            )}

                            {mode === 'final' && finalResult && (
                                <>
                                    <AssessmentScorePanel
                                        work={{ rubric: finalResult.rubric, annotations: finalResult.annotations }}
                                        wordTexts={wordTexts}
                                        preview={finalResult.result}
                                        direct={finalResult.direct}
                                        readOnly
                                    />
                                    {finalResult.notes && (
                                        <Card title="Catatan penilaian" compact>
                                            <p style={{ fontSize: 13 }}>{finalResult.notes}</p>
                                        </Card>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {markTarget && canMark && (
                        <MistakeMenu
                            key={`${markTarget.ayahKey}|${markTarget.wordId ?? ''}`}
                            anchor={markTarget.anchor}
                            title={markTarget.title}
                            titleIsArabic={markTarget.wordId !== null}
                            criteria={criteria}
                            markedRuleIds={new Set(
                                (markedMap.get(`${markTarget.ayahKey}|${markTarget.wordId ?? ''}`) ?? []).flatMap((a) => a.ruleId ?? []),
                            )}
                            onPick={(ruleId) => {
                                toggleMark(markTarget.ayahKey, markTarget.wordId, ruleId);
                                setMarkTarget(null);
                            }}
                            onClose={() => setMarkTarget(null)}
                        />
                    )}

                    <Dialog
                        open={leaveGuard.blocked && saveFailed}
                        onClose={leaveGuard.stay}
                        title="Perubahan terakhir belum tersimpan"
                        maxWidth={480}
                        actions={
                            <>
                                <Button variant="destructive" onClick={leaveGuard.leave}>
                                    Tinggalkan tanpa menyimpan
                                </Button>
                                <Button variant="primary" onClick={leaveGuard.stay}>
                                    Tetap di halaman ini
                                </Button>
                            </>
                        }
                    >
                        <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            {saveStatus.phase === 'error' || saveStatus.phase === 'conflict' ? saveStatus.message : ''} Bila
                            halaman ini ditinggalkan, perubahan yang belum tersimpan akan hilang.
                        </p>
                    </Dialog>

                    <Dialog
                        open={cancelOpen}
                        onClose={() => setCancelOpen(false)}
                        closeDisabled={actionBusy}
                        title="Batalkan draf penilaian ini?"
                        maxWidth={400}
                        actions={
                            <>
                                <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={actionBusy}>
                                    Kembali
                                </Button>
                                <Button variant="destructive" onClick={() => void handleCancelDraft()} disabled={actionBusy}>
                                    {actionBusy ? 'Membatalkan…' : 'Batalkan draf'}
                                </Button>
                            </>
                        }
                    >
                        <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            Draf penilaian yang belum selesai akan ditutup dan tidak masuk ke rekap nilai santri.
                        </p>
                    </Dialog>

                    <Dialog
                        open={conflictDialogOpen}
                        onClose={() => setConflictDialogOpen(false)}
                        title="Perbedaan versi draf"
                        maxWidth={500}
                        actions={
                            <>
                                <Button variant="ghost" onClick={() => setConflictDialogOpen(false)}>
                                    Pertahankan isian lokal
                                </Button>
                                <Button
                                    variant="primary"
                                    onClick={() => {
                                        setConflictDialogOpen(false);
                                        if (conflictCurrent) {
                                            void applyWork(conflictCurrent);
                                        } else {
                                            void loadAssessment();
                                        }
                                    }}
                                >
                                    Muat ulang dari data terbaru
                                </Button>
                            </>
                        }
                    >
                        <div className="stack-sm" style={{ fontSize: 13 }}>
                            <p style={{ color: 'var(--muted-foreground)' }}>
                                Versi lokal Anda memiliki {annotations.filter((a) => a.active).length} tanda kesalahan aktif, sedangkan versi terbaru di penyimpanan memiliki {conflictCurrent?.annotations.filter((a) => a.active).length ?? '—'} tanda (revisi {conflictCurrent?.lockVersion ?? '—'}).
                            </p>
                            <p>
                                Memuat ulang akan mengganti isian lokal dengan versi terbaru.
                            </p>
                        </div>
                    </Dialog>

                    {finalResult && (
                        <>
                            <VoidRecordDialog
                                open={voidOpen}
                                onClose={() => setVoidOpen(false)}
                                recordId={finalResult.recordId}
                                studentName={finalResult.student.name}
                                detailLabel={`${finalResult.activity.name} · ${formatDate(finalResult.finalizedAt)}`}
                                onVoided={() => void loadAssessment()}
                            />
                            <Dialog
                                open={reviseOpen}
                                onClose={() => setReviseOpen(false)}
                                closeDisabled={actionBusy}
                                title="Buat revisi nilai"
                                maxWidth={400}
                                actions={
                                    <>
                                        <Button variant="ghost" onClick={() => setReviseOpen(false)} disabled={actionBusy}>
                                            Batal
                                        </Button>
                                        <Button
                                            variant="primary"
                                            disabled={actionBusy || !reviseReason.trim()}
                                            onClick={() => void handleRevise()}
                                        >
                                            {actionBusy ? 'Membuat…' : 'Buat draf revisi'}
                                        </Button>
                                    </>
                                }
                            >
                                <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                                    Nilai lama tetap berlaku sampai revisi selesai disimpan.
                                </p>
                                <Field label="Alasan revisi" htmlFor="revise-reason">
                                    <Textarea
                                        id="revise-reason"
                                        rows={2}
                                        value={reviseReason}
                                        onChange={(e) => setReviseReason(e.target.value)}
                                        placeholder="Jelaskan perubahan yang diperlukan"
                                    />
                                </Field>
                            </Dialog>
                        </>
                    )}
                </>
            )}
        </AppShell>
    );
}
