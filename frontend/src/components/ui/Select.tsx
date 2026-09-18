import React, { forwardRef } from 'react';
import { cn } from './cn';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: React.ReactNode; containerClassName?: string };

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ label, id, children, className, containerClassName, ...props }, ref) => (
    <div className={containerClassName}>
        {label && <label htmlFor={id} className="field-label">{label}</label>}
        <select ref={ref} id={id} className={cn('field pr-8', className)} {...props}>{children}</select>
    </div>
));
Select.displayName = 'Select';
