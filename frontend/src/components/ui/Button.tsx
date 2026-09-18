import React from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'outline';
type Size = 'sm' | 'md' | 'lg';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
    loading?: boolean;
    icon?: React.ReactNode;
    children?: React.ReactNode;
};

const variants: Record<Variant, string> = {
    primary: 'bg-primary-600 text-white hover:bg-primary-700 focus-visible:ring-primary-500 shadow-sm',
    secondary: 'bg-gray-100 text-gray-800 hover:bg-gray-200 border border-gray-200 focus-visible:ring-gray-400',
    danger: 'bg-red-600 text-white hover:bg-red-500 focus-visible:ring-red-500 shadow-sm',
    success: 'bg-emerald-600 text-white hover:bg-emerald-500 focus-visible:ring-emerald-500 shadow-sm',
    ghost: 'bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900',
    outline: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 focus-visible:ring-gray-400 shadow-sm',
};
const sizes: Record<Size, string> = { sm: 'px-3 py-1.5 text-xs gap-1.5', md: 'px-4 py-2 text-sm gap-2', lg: 'px-5 py-3 text-base gap-2' };

export const Button: React.FC<ButtonProps> = ({ children, variant = 'primary', size = 'md', loading, icon, className, disabled, type = 'button', ...props }) => (
    <button
        type={type}
        disabled={disabled || loading}
        className={cn(
            'inline-flex items-center justify-center rounded-lg font-semibold transition-colors active:scale-[.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
            variants[variant], sizes[size], className
        )}
        {...props}
    >
        {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon}
        {children}
    </button>
);
