import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { IconButton } from './Button';
import { Kbd } from './Kbd';

export type SegmentedOption<T extends string> = {
    value: T;
    label: string;
    icon?: ReactNode;
    shortcut?: string;
    disabled?: boolean;
};

export function SegmentedControl<T extends string>({
    options,
    value,
    onChange,
    size = 'md',
    fullWidth = false,
    ariaLabel,
}: {
    options: SegmentedOption<T>[];
    value: T;
    onChange: (value: T) => void;
    size?: 'md' | 'lg';
    fullWidth?: boolean;
    ariaLabel: string;
}) {
    return (
        <div
            role="radiogroup"
            aria-label={ariaLabel}
            className={['segmented', size === 'lg' ? 'is-lg' : '', fullWidth ? 'is-full' : ''].filter(Boolean).join(' ')}
        >
            {options.map((opt) => {
                const selected = opt.value === value;
                return (
                    <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={opt.disabled}
                        className={selected ? 'segmented-item is-selected' : 'segmented-item'}
                        onClick={() => onChange(opt.value)}
                    >
                        {opt.icon}
                        <span>{opt.label}</span>
                        {opt.shortcut && <Kbd>{opt.shortcut}</Kbd>}
                    </button>
                );
            })}
        </div>
    );
}

export function Stepper({
    value,
    onChange,
    min = 0,
    max = 999,
    step = 1,
    formatValue,
    showShortcuts = false,
    decrementLabel = 'Kurangi',
    incrementLabel = 'Tambah',
}: {
    value: number;
    onChange: (value: number) => void;
    min?: number;
    max?: number;
    step?: number;
    formatValue?: (value: number) => string;
    showShortcuts?: boolean;
    decrementLabel?: string;
    incrementLabel?: string;
}) {
    return (
        <div className="stepper">
            <IconButton
                size="lg"
                label={decrementLabel}
                disabled={value <= min}
                onClick={() => onChange(Math.max(min, value - step))}
            >
                <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
            <span className="stepper-value tnum" aria-live="polite">
                {formatValue ? formatValue(value) : value}
            </span>
            <IconButton
                size="lg"
                label={incrementLabel}
                disabled={value >= max}
                onClick={() => onChange(Math.min(max, value + step))}
            >
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
            {showShortcuts && (
                <span className="row-inline" style={{ marginLeft: 'auto', gap: 4 }}>
                    <Kbd>−</Kbd>
                    <Kbd>+</Kbd>
                </span>
            )}
        </div>
    );
}
