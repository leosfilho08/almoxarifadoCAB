import React from 'react';
import { cn } from './cn';
import { IconInbox } from './Icons';

export const PageHeader: React.FC<{ title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, actions, icon }) => (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700">{icon}</div>}
            <div className="min-w-0">
                <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-gray-900">{title}</h1>
                {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
            </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
);

export const EmptyState: React.FC<{ title: string; description?: string; icon?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({ title, description, icon, action, className }) => (
    <div className={cn('flex flex-col items-center justify-center text-center py-12 px-6', className)}>
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-400">{icon || <IconInbox className="h-7 w-7" />}</div>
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
        // Três linhas na mesma altura em todos os cartões: ícone + título, número e descrição
        <Comp onClick={onClick} className={cn('group flex h-full w-full flex-col items-stretch justify-start text-left bg-white rounded-xl border border-gray-200 p-4', onClick && 'hover:border-primary-400 transition-colors')}>
            <div className="flex min-h-[2.5rem] items-center gap-2 sm:gap-3">
                {icon && <div className={cn('flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg', tones[tone])} aria-hidden="true">{icon}</div>}
                <p className="min-w-0 flex-1 text-xs font-semibold leading-tight text-gray-600">{title}</p>
                {action && <div className="shrink-0">{action}</div>}
            </div>
            {/* valor nunca é cortado: diminui no celular e quebra a linha se precisar */}
            <p className="mt-3 text-lg sm:text-2xl font-semibold text-gray-900 break-words leading-tight tabular-nums">{value}</p>
            {description && <p className="mt-1 text-xs leading-snug text-gray-600">{description}</p>}
        </Comp>
    );
};

export const Segmented = <T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: React.ReactNode }[]; className?: string }) => (
    <div className={cn('inline-flex max-w-full overflow-x-auto overscroll-x-contain rounded-lg bg-gray-100 p-0.5 border border-gray-300 [scrollbar-width:thin] [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]', className)} role="tablist">
        {options.map((o) => (
            <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
                className={cn('px-3.5 py-1 min-h-[32px] text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0',
                    value === o.value ? 'bg-primary-100 text-primary-700 font-semibold' : 'text-gray-600 hover:text-gray-900')}>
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
