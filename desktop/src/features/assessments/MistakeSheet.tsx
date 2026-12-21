import { useState } from 'react';
import type { Criterion } from '../../api/types';
import { Button, Dialog } from '../../components/ui';
import { formatDecimal } from '../../lib/format';
import { t } from '../../i18n';

/** Pilihan jenis kesalahan di ponsel: centang beberapa lalu terapkan sekaligus. */
export function MistakeSheet({
    title,
    criteria,
    markedRuleIds,
    onApply,
    onClose,
}: {
    title: string;
    criteria: Criterion[];
    markedRuleIds: ReadonlySet<string>;
    /** Menerima aturan yang berubah: baru dicentang atau dilepas. */
    onApply: (changedRuleIds: string[]) => void;
    onClose: () => void;
}) {
    const [checked, setChecked] = useState(markedRuleIds);
    const groups = criteria.filter((c) => c.rules.length > 0);

    const toggle = (ruleId: string) => {
        const next = new Set(checked);
        if (!next.delete(ruleId)) next.add(ruleId);
        setChecked(next);
    };

    const apply = () => {
        const all = groups.flatMap((c) => c.rules.map((r) => r.id));
        onApply(all.filter((id) => checked.has(id) !== markedRuleIds.has(id)));
    };

    return (
        <Dialog
            open
            closable
            onClose={onClose}
            title={title}
            actions={
                <>
                    <Button variant="secondary" disabled={markedRuleIds.size === 0} onClick={() => onApply([...markedRuleIds])}>
                        {t('Hapus')}
                    </Button>
                    <Button variant="primary" onClick={apply}>{t('Terapkan')}</Button>
                </>
            }
        >
            {groups.map((c) => (
                <fieldset key={c.id} className="sheet-group">
                    <legend>{c.name}</legend>
                    {c.rules.map((r) => (
                        <label key={r.id} className={checked.has(r.id) ? 'sheet-option is-selected' : 'sheet-option'}>
                            <input type="checkbox" checked={checked.has(r.id)} onChange={() => toggle(r.id)} />
                            <span>{r.name}</span>
                            <span className="tnum sheet-option-points">
                                −{formatDecimal(r.deductionPoints, { trimZeros: true })}
                            </span>
                        </label>
                    ))}
                </fieldset>
            ))}
        </Dialog>
    );
}
