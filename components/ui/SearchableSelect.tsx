import React, { useState, useRef, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react';

export interface SearchableSelectOption {
    value: string;
    label: string;
    sublabel?: string;
}

interface SearchableSelectProps {
    label?: string;
    value: string;
    onChange: (value: string) => void;
    options: SearchableSelectOption[];
    placeholder?: string;
    disabled?: boolean;
    emptyText?: string;
    className?: string;
}

// Combobox com busca: um <select> nativo com centenas de itens só permite
// pular por letra inicial, o que é inviável em listas grandes (fornecedores,
// produtos). Aqui o campo funciona como texto — digitar filtra a lista, e a
// opção escolhida fica exibida como valor do campo.
export const SearchableSelect = forwardRef<HTMLInputElement, SearchableSelectProps>(({
    label, value, onChange, options, placeholder = 'Selecione ou digite para buscar...', disabled, emptyText = 'Nenhum resultado encontrado.', className,
}, forwardedRef) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement);

    const selectedOption = options.find(o => o.value === value);

    const filteredOptions = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return options;
        return options.filter(o =>
            o.label.toLowerCase().includes(term) || (o.sublabel && o.sublabel.toLowerCase().includes(term))
        );
    }, [options, searchTerm]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
                setSearchTerm('');
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [searchTerm, isOpen]);

    const handleSelect = (opt: SearchableSelectOption) => {
        onChange(opt.value);
        setIsOpen(false);
        setSearchTerm('');
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'Enter') {
                e.preventDefault();
                setIsOpen(true);
            }
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex(i => Math.min(i + 1, filteredOptions.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex(i => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const opt = filteredOptions[highlightedIndex];
            if (opt) handleSelect(opt);
        } else if (e.key === 'Escape') {
            setIsOpen(false);
            setSearchTerm('');
        }
    };

    return (
        <div ref={containerRef} className={`relative ${className || ''}`}>
            {label && <label className="block text-[13px] font-medium text-apple-secondary mb-1.5">{label}</label>}
            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={isOpen ? searchTerm : (selectedOption?.label || '')}
                    onChange={e => { setSearchTerm(e.target.value); if (!isOpen) setIsOpen(true); }}
                    onFocus={() => { setIsOpen(true); setSearchTerm(''); }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled}
                    autoComplete="off"
                    className="w-full px-3.5 py-2.5 pr-9 bg-apple-bg border-0 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-apple-blue/40 focus:bg-white text-[15px] text-apple-text placeholder:text-apple-tertiary transition-all duration-200 disabled:opacity-60"
                />
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                </div>
            </div>
            {isOpen && !disabled && (
                <div className="absolute z-30 mt-1 w-full bg-white rounded-[10px] shadow-lg border border-apple-separator/50 max-h-64 overflow-y-auto custom-scrollbar">
                    {filteredOptions.length === 0 ? (
                        <p className="px-3.5 py-3 text-[13px] text-gray-500 text-center">{emptyText}</p>
                    ) : (
                        filteredOptions.map((opt, index) => (
                            <button
                                type="button"
                                key={opt.value}
                                onClick={() => handleSelect(opt)}
                                onMouseEnter={() => setHighlightedIndex(index)}
                                className={`w-full text-left px-3.5 py-2.5 text-[14px] transition-colors ${
                                    index === highlightedIndex ? 'bg-apple-blue/10 text-apple-blue' : 'text-apple-text hover:bg-apple-hover'
                                } ${opt.value === value ? 'font-semibold' : ''}`}
                            >
                                {opt.label}
                                {opt.sublabel && <span className="block text-[11px] text-gray-500">{opt.sublabel}</span>}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
});

SearchableSelect.displayName = 'SearchableSelect';
