import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { IconX } from './Icons';

type ModalProps = {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    subtitle?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    /** Compatibilidade com telas antigas (ex.: "max-w-4xl") */
    maxWidth?: string;
};

const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl', full: 'max-w-[96vw]' };

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, subtitle, children, footer, size = 'md', maxWidth }) => {
    // Fecha com ESC e trava a rolagem do fundo
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    }, [isOpen, onClose]);

    if (!isOpen) return null;
    return createPortal(
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/45 glass-blur p-0 sm:p-4 animate-fade-in" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div role="dialog" aria-modal="true" className={cn('bg-white w-full flex flex-col max-h-[92vh] rounded-t-2xl sm:rounded-2xl shadow-2xl ring-1 ring-black/5 border border-white/40 animate-scale-in', widths[size], maxWidth)}>
                <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-gray-100">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
                        {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
                    </div>
                    <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar"><IconX /></button>
                </div>
                <div className="px-5 py-5 overflow-y-auto flex-1">{children}</div>
                {footer && <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 rounded-b-2xl">{footer}</div>}
            </div>
        </div>,
        document.body
    );
};
