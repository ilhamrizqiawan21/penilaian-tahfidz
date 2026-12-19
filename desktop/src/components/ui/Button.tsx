import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Kbd } from './Kbd';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'link';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: 'md' | 'sm';
    fullWidth?: boolean;
    icon?: ReactNode;
    shortcut?: string;
};

export function Button({
    variant = 'secondary',
    size = 'md',
    fullWidth = false,
    icon,
    shortcut,
    className = '',
    type = 'button',
    children,
    ...rest
}: ButtonProps) {
    const classes = [
        variant === 'link' ? 'btn-link' : 'btn',
        variant !== 'link' ? `btn-${variant}` : '',
        variant !== 'link' && size === 'sm' ? 'btn-sm' : '',
        fullWidth ? 'btn-full' : '',
        className,
    ].filter(Boolean).join(' ');

    return (
        <button type={type} className={classes} {...rest}>
            {icon}
            {children}
            {shortcut && <Kbd onSolid={variant === 'primary' || variant === 'destructive'}>{shortcut}</Kbd>}
        </button>
    );
}

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
    size?: 'md' | 'lg';
    label: string;
    children: ReactNode;
};

export function IconButton({
    size = 'md',
    label,
    className = '',
    type = 'button',
    children,
    ...rest
}: IconButtonProps) {
    return (
        <button
            type={type}
            aria-label={label}
            title={label}
            className={['icon-btn', size === 'lg' ? 'icon-btn-lg' : '', className].filter(Boolean).join(' ')}
            {...rest}
        >
            {children}
        </button>
    );
}
