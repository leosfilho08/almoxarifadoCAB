import React from 'react';
import { cn } from './cn';

type CardProps = React.HTMLAttributes<HTMLDivElement> & { children: React.ReactNode };

export const Card: React.FC<CardProps> = ({ children, className, ...props }) => (
    <div className={cn('bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden', className)} {...props}>{children}</div>
);

export const CardHeader: React.FC<{ title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string }> = ({ title, subtitle, actions, className }) => (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4', className)}>
        <div className="min-w-0">
            <h3 className="font-bold text-gray-900">{title}</h3>
            {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
);
