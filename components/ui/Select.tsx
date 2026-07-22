import React, { forwardRef } from 'react';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
    label?: string;
    children: React.ReactNode;
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ label, id, children, className, ...props }, ref) => {
    return (
        <div>
            {label && <label htmlFor={id} className="block text-[13px] font-medium text-apple-secondary mb-1.5">{label}</label>}
            <select
                ref={ref}
                id={id}
                className={`w-full px-3.5 py-2.5 bg-apple-bg border-0 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-apple-blue/40 focus:bg-white text-[15px] text-apple-text transition-all duration-200 ${className || ''}`}
                {...props}
            >
                {children}
            </select>
        </div>
    );
});

Select.displayName = 'Select';