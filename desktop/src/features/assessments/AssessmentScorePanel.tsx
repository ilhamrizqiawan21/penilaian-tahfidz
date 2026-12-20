import { X } from 'lucide-react';
import type { AssessmentWork, ScoreResultDto } from '../../api/types';
import { formatDecimal } from '../../lib/format';
import { Card, IconButton, TextInput } from '../../components/ui';
import { t } from '../../i18n';

export function AssessmentScorePanel({
    work,
    preview,
    direct,
    onDirectChange,
    fieldErrors,
    readOnly = false,
    wordTexts,
    onRemoveAnnotation,
}: {
    work: Pick<AssessmentWork, 'rubric' | 'annotations'>;
    preview: ScoreResultDto;
    direct: Record<string, string>;
    onDirectChange?: (criterionId: string, value: string) => void;
    fieldErrors?: Record<string, string>;
    readOnly?: boolean;
    /** Teks kata per id, untuk menunjukkan kata yang ditandai. */
    wordTexts: ReadonlyMap<string, string>;
    onRemoveAnnotation?: (clientEventId: string) => void;
}) {
    const activePenalties = work.annotations.filter((a) => a.active && a.kind === 'penalty');

    return (
        <Card title={readOnly ? t('Nilai akhir') : t('Nilai sementara')} className="stack-sm">
            <div className="row-inline" style={{ gap: 12, alignItems: 'center' }}>
                <span className="tnum" style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.1 }}>
                    {formatDecimal(preview.displayScore, { trimZeros: true })}
                </span>
                <div>
                    <div
                        style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: preview.passed === true
                                ? 'var(--success)'
                                : preview.passed === false
                                    ? 'var(--accent-attention)'
                                    : 'var(--muted-foreground)',
                        }}
                    >
                        {preview.grade ?? (preview.complete ? (preview.passed ? t('Lulus') : t('Belum lulus')) : t('Belum lengkap'))}
                    </div>
                    <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {t('batas lulus')} {formatDecimal(work.rubric.passThreshold, { trimZeros: true })}
                    </div>
                </div>
            </div>

            <div>
                {work.rubric.criteria.map((c) => {
                    const scored = preview.criteria.find((sc) => sc.id === c.id);
                    const errMsg = fieldErrors?.[`direct.${c.id}`];
                    const deductions = scored?.deductions ?? [];
                    const lost = deductions.reduce((sum, d) => sum + Number(d.points), 0);
                    const detail = c.method === 'direct'
                        ? t('Isi nilai {0}–{1}', formatDecimal(c.minScore, { trimZeros: true }), formatDecimal(c.maxScore, { trimZeros: true }))
                        : deductions.length > 0
                            ? t('{0} kesalahan, −{1}', deductions.length, formatDecimal(lost, { trimZeros: true }))
                            : t('Belum ada kesalahan');
                    return (
                        <div
                            key={c.id}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(0, 1fr) 72px',
                                gap: 10,
                                alignItems: 'center',
                                padding: '8px 0',
                                borderBottom: '1px solid var(--border)',
                            }}
                        >
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                                <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    {detail}
                                </div>
                                {errMsg && (
                                    <div role="alert" style={{ fontSize: 12, color: 'var(--destructive)', marginTop: 2 }}>
                                        {errMsg}
                                    </div>
                                )}
                            </div>
                            {c.method === 'direct' && !readOnly && onDirectChange ? (
                                <TextInput
                                    size="sm"
                                    aria-label={t('Nilai {0}', c.name)}
                                    className="tnum"
                                    inputMode="decimal"
                                    value={direct[c.id] ?? ''}
                                    hasError={Boolean(errMsg)}
                                    onChange={(e) => onDirectChange(c.id, e.target.value)}
                                />
                            ) : (
                                <span className="tnum" style={{ fontSize: 14, fontWeight: 600, textAlign: 'right' }}>
                                    {formatDecimal(scored?.effectiveRaw, { trimZeros: true })}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="stack-sm" style={{ paddingTop: 4 }}>
                <div className="row-between">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{t('Kesalahan yang ditandai')}</span>
                    <span className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {activePenalties.length}
                    </span>
                </div>
                {activePenalties.length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {readOnly ? t('Tidak ada kesalahan yang ditandai.') : t('Belum ada.')}
                    </p>
                ) : (
                    <div className="stack-sm" style={{ gap: 10, maxHeight: 280, overflowY: 'auto' }}>
                        {activePenalties.map((ann) => {
                            const rule = work.rubric.criteria.flatMap((c) => c.rules).find((r) => r.id === ann.ruleId);
                            const errKey = `annotations.${ann.clientEventId}`;
                            const word = ann.wordId ? wordTexts.get(ann.wordId) : undefined;
                            const ruleName = rule?.name ?? t('Kesalahan');
                            return (
                                <div key={ann.clientEventId}>
                                    <div className="mistake-row">
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontWeight: 500 }}>{ruleName}</div>
                                            <div className="mistake-row-place">
                                                <span className="tnum">{t('Ayat')} {ann.ayah}</span>
                                                {word && <span className="mistake-word" lang="ar" dir="rtl">{word}</span>}
                                            </div>
                                        </div>
                                        <span className="tnum mistake-row-points">
                                            {rule ? `−${formatDecimal(rule.deductionPoints, { trimZeros: true })}` : ''}
                                        </span>
                                        {onRemoveAnnotation && (
                                            <IconButton
                                                label={t('Hapus {0}, ayat {1}', ruleName, ann.ayah)}
                                                onClick={() => onRemoveAnnotation(ann.clientEventId)}
                                            >
                                                <X size={14} strokeWidth={1.75} aria-hidden="true" />
                                            </IconButton>
                                        )}
                                    </div>
                                    {fieldErrors?.[errKey] && (
                                        <p role="alert" style={{ fontSize: 11, color: 'var(--destructive)' }}>
                                            {fieldErrors[errKey]}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </Card>
    );
}
