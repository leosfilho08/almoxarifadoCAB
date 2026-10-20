import React from 'react';
import { cn } from './cn';
import { IconInbox } from './Icons';

export const PageHeader: React.FC<{ title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; icon?: React.ReactNode }> = ({ title, subtitle, actions, icon }) => (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">{icon}</div>}
            <div className="min-w-0">
                <h1 className="text-2xl md:text-3xl font-black tracking-tight text-gray-900">{title}</h1>
                {subtitle && <p className="text-sm text-gray-600 mt-0.5">{subtitle}</p>}
            </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
);

export const EmptyState: React.FC<{ title: string; description?: string; icon?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({ title, description, icon, action, className }) => (
    <div className={cn('flex flex-col items-center justify-center text-center py-12 px-6', className)}>
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">{icon || <IconInbox className="h-7 w-7" />}</div>
        <p className="font-bold text-gray-800">{title}</p>
        {description && <p className="mt-1 max-w-sm text-sm text-gray-600">{description}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);

/**
 * Cartão de indicador. Quando clicável, o cartão inteiro é um botão; a "action" (ex.: editar limite)
 * fica fora dele — botão dentro de botão não funciona no teclado nem em leitores de tela.
 */
export const StatCard: React.FC<{ title: string; value: React.ReactNode; description?: React.ReactNode; icon?: React.ReactNode; tone?: 'primary' | 'amber' | 'emerald' | 'sky' | 'rose' | 'indigo'; onClick?: () => void; action?: React.ReactNode }> = ({ title, value, description, icon, tone = 'primary', onClick, action }) => {
    const tones = {
        primary: 'bg-primary-100 text-primary-700', amber: 'bg-amber-100 text-amber-700', emerald: 'bg-emerald-100 text-emerald-700',
        sky: 'bg-sky-100 text-sky-700', rose: 'bg-rose-100 text-rose-700', indigo: 'bg-indigo-100 text-indigo-700',
    };
    const body = (
        <>
            {icon && <div className={cn('hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', tones[tone])} aria-hidden="true">{icon}</div>}
            <div className="min-w-0 flex-1">
                <p className={cn('text-xs font-bold uppercase tracking-wider text-gray-600', action && 'pr-8')}>{title}</p>
                <p className="mt-1 text-xl sm:text-2xl font-black leading-tight text-gray-900 break-words tabular-nums">{value}</p>
                {description && <p className="mt-0.5 text-xs text-gray-600">{description}</p>}
            </div>
        </>
    );
    return (
        <div className={cn('group relative w-full bg-white rounded-2xl border border-gray-200/80 shadow-sm', onClick && 'hover:border-primary-300 hover:shadow-md transition-all')}>
            {onClick
                ? <button type="button" onClick={onClick} className="flex h-full w-full items-start gap-4 rounded-2xl p-4 sm:p-5 text-left">{body}</button>
                : <div className="flex items-start gap-4 p-4 sm:p-5">{body}</div>}
            {action && <div className="absolute right-3 top-3">{action}</div>}
        </div>
    );
};

export const Segmented = <T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: NoInfer<T>) => void; options: { value: NoInfer<T>; label: React.ReactNode }[]; className?: string }) => (
    // Quebra em linhas no celular em vez de esconder opções numa rolagem lateral sem indicação
    <div className={cn('inline-flex flex-wrap gap-0.5 rounded-xl bg-gray-100 p-1 border border-gray-200', className)} role="tablist">
        {options.map((o) => (
            <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
                className={cn('flex-1 sm:flex-none px-3.5 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap',
                    value === o.value ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-700 hover:text-gray-900')}>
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
