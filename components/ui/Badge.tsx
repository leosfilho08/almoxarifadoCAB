import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'secondary' | 'indigo';

interface BadgeProps {
    children: React.ReactNode;
    variant?: BadgeVariant;
    className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'secondary', className = '' }) => {
    const variants = {
        success: 'bg-apple-green/12 text-apple-green',
        warning: 'bg-apple-orange/12 text-apple-orange',
        danger: 'bg-apple-red/12 text-apple-red',
        info: 'bg-apple-blue/10 text-apple-blue',
        secondary: 'bg-apple-bg text-apple-secondary',
        indigo: 'bg-indigo-50 text-indigo-600',
    };

    return (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide ${variants[variant]} ${className}`}>
            {children}
        </span>
    );
};
