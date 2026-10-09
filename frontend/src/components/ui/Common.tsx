import React from 'react';
import { cn } from './cn';
import { IconInbox } from './Icons';

export const PageHeader: React.FC<{ title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, actions, icon }) => (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">{icon}</div>}
            <div className="min-w-0">
                <h1 className="text-2xl md:text-3xl font-black tracking-tight text-gray-900">{title}</h1>
                {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
            </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
);

export const EmptyState: React.FC<{ title: string; description?: string; icon?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({ title, description, icon, action, className }) => (
    <div className={cn('flex flex-col items-center justify-center text-center py-12 px-6', className)}>
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">{icon || <IconInbox className="h-7 w-7" />}</div>
        <p className="font-bold text-gray-800">{title}</p>
        {description && <p className="mt-1 max-w-sm text-sm text-gray-500">{description}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);

export const StatCard: React.FC<{ title: string; value: React.ReactNode; description?: React.ReactNode; icon?: React.ReactNode; tone?: 'primary' | 'amber' | 'emerald' | 'sky' | 'rose' | 'indigo'; onClick?: () => void; action?: React.ReactNode }> = ({ title, value, description, icon, tone = 'primary', onClick, action }) => {
    const tones = {
        primary: 'bg-primary-100 text-primary-700', amber: 'bg-amber-100 text-amber-700', emerald: 'bg-emerald-100 text-emerald-700',
        sky: 'bg-sky-100 text-sky-700', rose: 'bg-rose-100 text-rose-700', indigo: 'bg-indigo-100 text-indigo-700',
    };
    const Comp: any = onClick ? 'button' : 'div';
    return (
        <Comp onClick={onClick} className={cn('group w-full text-left bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row items-start gap-2 sm:gap-4', onClick && 'hover:border-primary-300 hover:shadow-md transition-all')}>
            {icon && <div className={cn('flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl', tones[tone])} aria-hidden="true">{icon}</div>}
            <div className="min-w-0 w-full flex-1">
                <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-500">{title}</p>
                    {action}
                </div>
                {/* valor nunca é cortado: diminui no celular e quebra a linha se precisar */}
                <p className="mt-1 text-lg sm:text-2xl font-black text-gray-900 break-words leading-tight tabular-nums">{value}</p>
                {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
            </div>
        </Comp>
    );
};

export const Segmented = <T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: React.ReactNode }[]; className?: string }) => (
    <div className={cn('inline-flex max-w-full overflow-x-auto overscroll-x-contain rounded-xl bg-gray-100 p-1 border border-gray-200 [scrollbar-width:thin] [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]', className)} role="tablist">
        {options.map((o) => (
            <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
                className={cn('px-3.5 py-1.5 min-h-[36px] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0',
                    value === o.value ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900')}>
                {o.label}
            </button>
        ))}
    </div>
);

export const Spinner: React.FC<{ className?: string; label?: string }> = ({ className, label }) => (
    <div className={cn('flex items-center justify-center gap-3 py-10 text-gray-500', className)}>
        <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary-500 border-t-transparent" />
        {label && <span className="text-sm font-medium">{label}</span>}
    </div>
);

/** Debounce de valor (busca sem travar a digitação). */
export const useDebounced = <T,>(value: T, ms = 200) => {
    const [v, setV] = React.useState(value);
    React.useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
    return v;
};
