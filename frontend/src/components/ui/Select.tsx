import React, { forwardRef, useId } from 'react';
import { cn } from './cn';

/** Nome acessível de um filtro sem rótulo visível: usa o texto da primeira opção (ex.: "Todos os status"). */
const primeiraOpcao = (children: React.ReactNode): string | undefined => {
    let achado: string | undefined;
    React.Children.forEach(children, (c) => {
        if (achado || !React.isValidElement(c)) return;
        const el = c as React.ReactElement<any>;
        if (el.type === 'option') { const t = el.props.children; achado = Array.isArray(t) ? t.join('') : typeof t === 'string' ? t : undefined; }
        else if (el.props?.children) achado = primeiraOpcao(el.props.children);
    });
    return achado;
};

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: React.ReactNode; containerClassName?: string };

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ label, id, children, className, containerClassName, ...props }, ref) => {
    const automatico = useId();
    const campoId = id || `lista-${automatico}`;
    return (
    <div className={containerClassName}>
        {label && <label htmlFor={campoId} className="field-label">{label}</label>}
        <select ref={ref} id={campoId} aria-label={!label && !props['aria-label'] && !props['aria-labelledby'] ? primeiraOpcao(children) : undefined} className={cn('field pr-8', className)} {...props}>{children}</select>
    </div>
    );
});
Select.displayName = 'Select';
