import React, { forwardRef } from 'react';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
    label?: string;
    icon?: React.ReactNode;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, id, icon, ...props }, ref) => {
    const hasIcon = !!icon;
    const paddingClass = hasIcon ? 'pl-10' : 'px-3.5';

    return (
        <div>
            {label && <label htmlFor={id} className="block text-[13px] font-medium text-apple-secondary mb-1.5">{label}</label>}
            <div className="relative">
                {hasIcon && (
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                        {icon}
                    </div>
                )}
                <input
                    ref={ref}
                    id={id}
                    {...props}
                    className={`w-full py-2.5 bg-apple-bg border-0 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-apple-blue/40 focus:bg-white text-[15px] text-apple-text placeholder:text-apple-tertiary transition-all duration-200 ${paddingClass} ${props.className || ''}`}
                />
            </div>
        </div>
    );
});

Input.displayName = 'Input';