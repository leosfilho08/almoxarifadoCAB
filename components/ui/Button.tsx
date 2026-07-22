import React from 'react';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'success';
    children: React.ReactNode;
};

export const Button: React.FC<ButtonProps> = ({ children, variant = 'primary', className = '', ...props }) => {
    const baseClasses = 'inline-flex items-center justify-center px-4 py-2.5 rounded-[10px] font-medium text-[14px] focus:outline-none focus:ring-2 focus:ring-offset-2 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.97]';

    const variantClasses = {
        primary: 'bg-apple-blue hover:bg-blue-600 focus:ring-apple-blue/40 text-white shadow-sm',
        secondary: 'bg-apple-bg hover:bg-gray-200/80 focus:ring-gray-300 text-apple-text',
        danger: 'bg-apple-red hover:opacity-85 focus:ring-apple-red/40 text-white shadow-sm',
        success: 'bg-apple-green hover:opacity-85 focus:ring-apple-green/40 text-white shadow-sm',
    };

    return (
        <button className={`${baseClasses} ${variantClasses[variant]} ${className}`} {...props}>
            {children}
        </button>
    );
};