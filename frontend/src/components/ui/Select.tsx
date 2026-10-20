import React, { forwardRef, useId } from 'react';
import { cn } from './cn';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: React.ReactNode; containerClassName?: string };

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ label, id, children, className, containerClassName, ...props }, ref) => {
    const automatico = useId();
    const campoId = id || `lista-${automatico}`;
    return (
    <div className={containerClassName}>
        {label && <label htmlFor={campoId} className="field-label">{label}</label>}
        <select ref={ref} id={campoId} className={cn('field pr-8', className)} {...props}>{children}</select>
    </div>
    );
});
Select.displayName = 'Select';
