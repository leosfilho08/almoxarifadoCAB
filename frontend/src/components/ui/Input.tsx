import React, { forwardRef, useId } from 'react';
import { cn } from './cn';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; icon?: React.ReactNode; hint?: string; containerClassName?: string };

// Sem "id" explícito, gera um: o rótulo fica sempre ligado ao campo (leitor de tela e clique no rótulo)
export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, id, icon, hint, className, containerClassName, ...props }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;
    const hintId = hint ? `${fieldId}-hint` : undefined;
    return (
        <div className={containerClassName}>
            {label && <label htmlFor={fieldId} className="field-label">{label}</label>}
            <div className="relative">
                {icon && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500">{icon}</div>}
                <input ref={ref} id={fieldId} aria-describedby={hintId} {...props} className={cn('field', icon && 'pl-10', className)} />
            </div>
            {hint && <p id={hintId} className="mt-1 text-xs text-gray-600">{hint}</p>}
        </div>
    );
});
Input.displayName = 'Input';

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ label, id, className, ...props }, ref) => {
    const autoId = useId();
    const fieldId = id || autoId;
    return (
        <div>
            {label && <label htmlFor={fieldId} className="field-label">{label}</label>}
            <textarea ref={ref} id={fieldId} {...props} className={cn('field min-h-[72px]', className)} />
        </div>
    );
});
Textarea.displayName = 'Textarea';
