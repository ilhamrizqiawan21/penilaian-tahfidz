import type { AssessmentWork, ScoreResultDto } from '../../api/types';
import { formatDecimal } from '../../lib/format';
import { Card, Field, Kbd, TextInput } from '../../components/ui';

export function AssessmentScorePanel({
    work,
    preview,
    direct,
    onDirectChange,
    fieldErrors,
    readOnly = false,
}: {
    work: Pick<AssessmentWork, 'rubric' | 'annotations'>;
    preview: ScoreResultDto;
    direct: Record<string, string>;
    onDirectChange?: (criterionId: string, value: string) => void;
    fieldErrors?: Record<string, string>;
    readOnly?: boolean;
}) {
    const activePenalties = work.annotations.filter((a) => a.active && a.kind === 'penalty');
    const totalDeductions = preview.criteria.reduce(
        (sum, c) => sum + c.deductions.reduce((s, d) => s + Number(d.points), 0),
        0,
    );

    const ruleNameById = new Map<string, string>();
    for (const c of work.rubric.criteria) {
        for (const r of c.rules) {
            ruleNameById.set(r.id, r.name);
        }
    }

    return (
        <Card title="Nilai sementara" className="stack-sm">
            <div className="row-inline" style={{ gap: 12, alignItems: 'center' }}>
                <span className="tnum" style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.1 }}>
                    {formatDecimal(preview.displayScore)}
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
                        {preview.grade ?? (preview.complete ? (preview.passed ? 'Lulus' : 'Belum lulus') : 'Belum lengkap')}
                    </div>
                    <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        batas lulus {formatDecimal(work.rubric.passThreshold, { trimZeros: true })}
                    </div>
                </div>
            </div>

            <div>
                {work.rubric.criteria.map((c) => {
                    const scored = preview.criteria.find((sc) => sc.id === c.id);
                    const errMsg = fieldErrors?.[`direct.${c.id}`];
                    const methodLabel = c.method === 'deduction'
                        ? `${formatDecimal(c.maxScore, { trimZeros: true })} − ${scored?.deductions.length ?? 0} kesalahan`
                        : `isi langsung ${formatDecimal(c.minScore, { trimZeros: true })}–${formatDecimal(c.maxScore, { trimZeros: true })}`;
                    return (
                        <div
                            key={c.id}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(0, 1fr) 72px 48px',
                                gap: 10,
                                alignItems: 'center',
                                padding: '8px 0',
                                borderBottom: '1px solid var(--border)',
                            }}
                        >
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                                <div className="tnum" style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                    {methodLabel} · bobot {formatDecimal(c.weight, { trimZeros: true })}%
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
                                    aria-label={`Nilai ${c.name}`}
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
                            <span className="tnum" style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted-foreground)', textAlign: 'right' }}>
                                {formatDecimal(scored?.weighted)}
                            </span>
                        </div>
                    );
                })}
            </div>

            <div className="stack-sm" style={{ paddingTop: 4 }}>
                <div className="row-between">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Kesalahan hafalan</span>
                    <span className="row-inline tnum" style={{ gap: 6, fontSize: 12, color: 'var(--muted-foreground)' }}>
                        <span>{activePenalties.length} · −{formatDecimal(totalDeductions, { trimZeros: true })}</span>
                        {!readOnly && <Kbd>Ctrl Z</Kbd>}
                    </span>
                </div>
                {activePenalties.length === 0 ? (
                    <p style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        Belum ada tanda kesalahan. Klik kata atau nomor ayat pada lembar di kiri.
                    </p>
                ) : (
                    <div className="stack-sm" style={{ gap: 4, maxHeight: 220, overflowY: 'auto' }}>
                        {activePenalties.map((ann) => {
                            const rule = work.rubric.criteria.flatMap((c) => c.rules).find((r) => r.id === ann.ruleId);
                            const errKey = `annotations.${ann.clientEventId}`;
                            return (
                                <div key={ann.clientEventId}>
                                    <div className="row-between" style={{ fontSize: 13, minHeight: 26 }}>
                                        <span className="tnum" style={{ fontWeight: 500 }}>{ann.ayah}</span>
                                        <span style={{ color: 'var(--muted-foreground)', marginLeft: 'auto', marginRight: 8 }}>
                                            {ann.ruleId ? (ruleNameById.get(ann.ruleId) ?? 'Kesalahan') : 'Catatan'}
                                        </span>
                                        <span className="tnum" style={{ fontWeight: 600, color: 'var(--accent-attention)', minWidth: 24, textAlign: 'right' }}>
                                            {rule ? `−${formatDecimal(rule.deductionPoints, { trimZeros: true })}` : ''}
                                        </span>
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

            {!readOnly && (
                <Field label="Catatan guru" htmlFor="sheet-notes">
                    <span className="sr-only">Catatan disimpan otomatis bersama draf</span>
                </Field>
            )}
        </Card>
    );
}
