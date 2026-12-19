import type { Criterion } from '../../api/types';

/** Pemilih jenis kesalahan aktif, dikelompokkan per kriteria. Semua aturan ditampilkan dan boleh turun baris. */
export function RulePicker({
    criteria,
    value,
    onChange,
}: {
    criteria: Criterion[];
    value: string;
    onChange: (ruleId: string) => void;
}) {
    const groups = criteria.filter((c) => c.rules.length > 0);
    return (
        <div className="rule-picker" role="radiogroup" aria-label="Jenis kesalahan yang ditandai">
            {groups.map((c) => (
                <div key={c.id} className="rule-picker-group">
                    <span className="rule-picker-label">{c.name}</span>
                    <div className="rule-picker-chips">
                        {c.rules.map((r) => {
                            const selected = r.id === value;
                            return (
                                <button
                                    key={r.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    className={selected ? 'rule-chip is-selected' : 'rule-chip'}
                                    onClick={() => onChange(r.id)}
                                >
                                    {r.name} <span className="rule-chip-points">−{r.deductionPoints.replace(/\.0+$/, '')}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
}
