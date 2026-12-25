import React, { forwardRef, useId } from 'react';
import { cn } from './cn';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; icon?: React.ReactNode; hint?: string; containerClassName?: string };

/**
 * Campo de texto. O rótulo é sempre LIGADO ao campo (htmlFor/id), mesmo quando a tela
 * não informa um id: assim leitores de tela anunciam o nome do campo e clicar no
 * rótulo coloca o cursor no campo. A dica também é anunciada (aria-describedby).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, id, icon, hint, className, containerClassName, ...props }, ref) => {
    const automatico = useId();
    const campoId = id || `campo-${automatico}`;
    const dicaId = hint ? `${campoId}-dica` : undefined;
    return (
        <div className={containerClassName}>
            {label && <label htmlFor={campoId} className="field-label">{label}</label>}
            <div className="relative">
                {icon && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400" aria-hidden="true">{icon}</div>}
                <input ref={ref} id={campoId} aria-describedby={dicaId} aria-label={!label && !props['aria-label'] && !props['aria-labelledby'] ? props.placeholder : undefined} {...props} className={cn('field', icon && 'pl-10', className)} />
            </div>
            {hint && <p id={dicaId} className="mt-1 text-xs text-gray-600">{hint}</p>}
        </div>
    );
});
Input.displayName = 'Input';

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ label, id, className, ...props }, ref) => {
    const automatico = useId();
    const campoId = id || `texto-${automatico}`;
    return (
        <div>
            {label && <label htmlFor={campoId} className="field-label">{label}</label>}
            <textarea ref={ref} id={campoId} {...props} className={cn('field min-h-[72px]', className)} />
        </div>
    );
});
Textarea.displayName = 'Textarea';
