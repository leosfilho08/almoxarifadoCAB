import React from 'react';
import { cn } from './cn';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'secondary' | 'indigo' | 'primary';

const variants: Record<BadgeVariant, string> = {
    success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-100 text-amber-700 border-amber-200',
    danger: 'bg-rose-100 text-rose-700 border-rose-200',
    info: 'bg-sky-100 text-sky-700 border-sky-200',
    secondary: 'bg-gray-100 text-gray-600 border-gray-200',
    indigo: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    primary: 'bg-primary-100 text-primary-700 border-primary-200',
};

export const Badge: React.FC<{ children: React.ReactNode; variant?: BadgeVariant; className?: string }> = ({ children, variant = 'secondary', className }) => (
    <span className={cn('inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap', variants[variant], className)}>{children}</span>
);
