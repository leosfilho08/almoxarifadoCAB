
import React from 'react';

type ModalProps = {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    maxWidth?: string;
};

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, footer, maxWidth = 'max-w-2xl' }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`bg-white rounded-[20px] shadow-2xl w-full ${maxWidth} mx-4 sm:mx-0 flex flex-col max-h-[90vh] animate-scale-in`} onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center px-6 pt-6 pb-4 flex-shrink-0">
                    <h3 className="text-[19px] font-semibold text-apple-text">{title}</h3>
                    <button onClick={onClose} className="p-1.5 rounded-full hover:bg-apple-hover text-apple-tertiary hover:text-apple-secondary transition-all duration-200">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                <div className="px-6 pb-6 overflow-y-auto flex-grow custom-scrollbar">
                    {children}
                </div>
                {footer && (
                    <div className="px-6 py-4 border-t border-apple-separator bg-apple-bg/50 flex-shrink-0 rounded-b-[20px]">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
};
