import React from 'react';
import { cn } from './cn';

type CardProps = React.HTMLAttributes<HTMLDivElement> & { children: React.ReactNode };

export const Card: React.FC<CardProps> = ({ children, className, ...props }) => (
    <div className={cn('surface-glass spotlight rounded-2xl overflow-hidden', className)} {...props}>{children}</div>
);

export const CardHeader: React.FC<{ title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string }> = ({ title, subtitle, actions, className }) => (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3', className)}>
        <div className="min-w-0">
            <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
            {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
);
