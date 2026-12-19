import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export function Field({
    label,
    htmlFor,
    right,
    helper,
    error,
    children,
}: {
    label: string;
    htmlFor?: string;
    right?: ReactNode;
    helper?: ReactNode;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="field">
            <div className="field-label-row">
                <label className="field-label" htmlFor={htmlFor}>{label}</label>
                {right && <span className="field-right tnum">{right}</span>}
            </div>
            {children}
            {(error || helper) && (
                <span className={error ? 'field-helper is-error' : 'field-helper tnum'} role={error ? 'alert' : undefined}>
                    {error ?? helper}
                </span>
            )}
        </div>
    );
}

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
    icon?: ReactNode;
    trailing?: ReactNode;
    size?: 'md' | 'sm';
    hasError?: boolean;
};

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
    { icon, trailing, size = 'md', hasError = false, disabled, className = '', ...rest },
    ref,
) {
    const wrapClass = [
        'input-wrap',
        size === 'sm' ? 'is-sm' : '',
        hasError ? 'is-error' : '',
        disabled ? 'is-disabled' : '',
        className,
    ].filter(Boolean).join(' ');

    return (
        <div className={wrapClass}>
            {icon && <span className="input-icon" aria-hidden="true">{icon}</span>}
            <input ref={ref} disabled={disabled} aria-invalid={hasError || undefined} {...rest} />
            {trailing && <span className="input-trailing tnum">{trailing}</span>}
        </div>
    );
});

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
    controlSize?: 'md' | 'sm';
    hasError?: boolean;
};

export function Select({ controlSize = 'md', hasError = false, className = '', children, ...rest }: SelectProps) {
    return (
        <select
            className={['select-control', controlSize === 'sm' ? 'is-sm' : '', hasError ? 'is-error' : '', className].filter(Boolean).join(' ')}
            aria-invalid={hasError || undefined}
            {...rest}
        >
            {children}
        </select>
    );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
    hasError?: boolean;
};

export function Textarea({ hasError = false, className = '', ...rest }: TextareaProps) {
    return (
        <textarea
            className={['textarea-control', hasError ? 'is-error' : '', className].filter(Boolean).join(' ')}
            aria-invalid={hasError || undefined}
            {...rest}
        />
    );
}

export function Checkbox({
    label,
    checked,
    onChange,
    disabled,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}) {
    return (
        <label className="check-row" style={disabled ? { opacity: 0.6 } : undefined}>
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span>{label}</span>
        </label>
    );
}
