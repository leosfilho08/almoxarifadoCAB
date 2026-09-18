import React, { forwardRef } from 'react';
import { cn } from './cn';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; icon?: React.ReactNode; hint?: string; containerClassName?: string };

export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, id, icon, hint, className, containerClassName, ...props }, ref) => (
    <div className={containerClassName}>
        {label && <label htmlFor={id} className="field-label">{label}</label>}
        <div className="relative">
            {icon && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">{icon}</div>}
            <input ref={ref} id={id} {...props} className={cn('field', icon && 'pl-10', className)} />
        </div>
        {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
));
Input.displayName = 'Input';

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ label, id, className, ...props }, ref) => (
    <div>
        {label && <label htmlFor={id} className="field-label">{label}</label>}
        <textarea ref={ref} id={id} {...props} className={cn('field min-h-[72px]', className)} />
    </div>
));
Textarea.displayName = 'Textarea';
