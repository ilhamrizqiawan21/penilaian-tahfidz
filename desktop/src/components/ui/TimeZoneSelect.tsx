import { useMemo } from 'react';
import { Select } from './Field';
import { t } from '../../i18n';
import { COMMON_TIME_ZONES, otherTimeZones } from '../../lib/timeZones';

export function TimeZoneSelect({ id, value, hasError, onChange }: {
    id: string;
    value: string;
    hasError?: boolean;
    onChange: (timeZone: string) => void;
}) {
    const others = useMemo(() => otherTimeZones(value), [value]);
    return (
        <Select id={id} value={value} hasError={hasError} onChange={(e) => onChange(e.target.value)}>
            {COMMON_TIME_ZONES.map((zone) => (
                <option key={zone.value} value={zone.value}>{zone.label}</option>
            ))}
            <optgroup label={t('Zona waktu lain')}>
                {others.map((zone) => (
                    <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>
                ))}
            </optgroup>
        </Select>
    );
}
