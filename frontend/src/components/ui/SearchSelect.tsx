import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { IconChevronDown, IconSearch, IconCheck, IconX } from './Icons';
import { normalize } from '../../lib/format';

export interface SearchOption {
    value: string;
    label: string;
    description?: string;   // 2ª linha (ex.: CNPJ · contato)
    meta?: string;          // canto direito (ex.: "12 notas")
    keywords?: string;      // termos extras para a busca
}

interface Props {
    options: SearchOption[];
    value: string;
    onChange: (value: string) => void;
    label?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    disabled?: boolean;
    required?: boolean;
    emptyText?: string;
    /** valores exibidos primeiro, em um grupo destacado */
    recent?: string[];
    /** título desse grupo (padrão: "Usados recentemente") */
    recentLabel?: string;
    /** opção para limpar (ex.: "Todos os fornecedores") */
    clearLabel?: string;
    /** conteúdo fixo no rodapé da lista (ex.: botão "Cadastrar novo") */
    footer?: (close: () => void, term: string) => React.ReactNode;
    className?: string;
    sort?: boolean;
    maxRender?: number;
}

export interface SearchSelectHandle { focus: () => void; open: () => void; }

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** Destaca o trecho buscado no texto. */
const Highlight: React.FC<{ text: string; term: string }> = ({ text, term }) => {
    if (!term) return <>{text}</>;
    const idx = normalize(text).indexOf(term);
    if (idx < 0) return <>{text}</>;
    return <>{text.slice(0, idx)}<mark className="rounded bg-primary-100 px-0.5 text-primary-800">{text.slice(idx, idx + term.length)}</mark>{text.slice(idx + term.length)}</>;
};

/**
 * Seleção com busca (combobox acessível): ordem alfabética, busca sem acentos,
 * navegação por teclado (↑ ↓ Enter Esc), destaque do termo e grupo de recentes.
 * A lista abre em um portal, então funciona dentro de modais com rolagem.
 */
export const SearchSelect = forwardRef<SearchSelectHandle, Props>(({
    options, value, onChange, label, placeholder = 'Selecione...', searchPlaceholder = 'Digite para buscar...', disabled, required,
    emptyText = 'Nada encontrado.', recent = [], recentLabel = 'Usados recentemente', clearLabel, footer, className, sort = true, maxRender = 150,
}, ref) => {
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState('');
    const [active, setActive] = useState(0);
    const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean; maxH: number }>({ left: 0, top: 0, width: 320, up: false, maxH: 360 });
    const btnRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const id = useMemo(() => `ss-${Math.random().toString(36).slice(2, 8)}`, []);

    useImperativeHandle(ref, () => ({ focus: () => btnRef.current?.focus(), open: () => setOpen(true) }), []);

    const sorted = useMemo(() => (sort ? [...options].sort((a, b) => collator.compare(a.label, b.label)) : options), [options, sort]);
    const indexed = useMemo(() => sorted.map((o) => ({ o, text: normalize(`${o.label} ${o.description || ''} ${o.keywords || ''}`) })), [sorted]);
    const q = normalize(term.trim());

    const items = useMemo(() => {
        const list: { o: SearchOption | null; group?: string }[] = [];
        if (!q) {
            if (clearLabel) list.push({ o: { value: '', label: clearLabel } });
            const rec = recent.map((v) => sorted.find((o) => o.value === v)).filter(Boolean) as SearchOption[];
            if (rec.length) { list.push({ o: null, group: recentLabel }); rec.forEach((o) => list.push({ o })); list.push({ o: null, group: `Todos (A–Z) · ${sorted.length}` }); }
            sorted.slice(0, maxRender).forEach((o) => list.push({ o }));
        } else {
            const words = q.split(/\s+/).filter(Boolean);
            indexed.filter((x) => words.every((w) => x.text.includes(w)))
                // quem começa com o termo aparece primeiro
                .sort((a, b) => Number(!normalize(a.o.label).startsWith(q)) - Number(!normalize(b.o.label).startsWith(q)))
                .slice(0, maxRender).forEach((x) => list.push({ o: x.o }));
        }
        return list;
    }, [q, sorted, indexed, recent, recentLabel, clearLabel, maxRender]);

    const selectable = items.map((x, i) => (x.o ? i : -1)).filter((i) => i >= 0);
    const totalMatches = q ? indexed.filter((x) => q.split(/\s+/).every((w) => x.text.includes(w))).length : sorted.length;

    const place = useCallback(() => {
        const r = btnRef.current?.getBoundingClientRect();
        if (!r) return;
        const width = Math.min(window.innerWidth - 16, Math.max(r.width, 460));
        const spaceBelow = window.innerHeight - r.bottom - 12;
        const up = spaceBelow < 280 && r.top > spaceBelow;
        const maxH = Math.min(420, up ? r.top - 12 : spaceBelow);
        setPos({ left: Math.min(r.left, window.innerWidth - width - 8), top: up ? r.top - 4 : r.bottom + 4, width, up, maxH });
    }, []);

    useLayoutEffect(() => { if (open) place(); }, [open, place]);
    useEffect(() => {
        if (!open) return;
        setTimeout(() => inputRef.current?.focus(), 0);
        const onScroll = (e: Event) => { if (panelRef.current && panelRef.current.contains(e.target as Node)) return; place(); };
        const onDown = (e: MouseEvent) => {
            if (panelRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node)) return;
            setOpen(false);
        };
        window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', place); document.addEventListener('mousedown', onDown);
        return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', place); document.removeEventListener('mousedown', onDown); };
    }, [open, place]);
    useEffect(() => { setActive(selectable[0] ?? 0); }, [q, open]); // eslint-disable-line

    useEffect(() => { // mantém o item ativo visível
        listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    const choose = (v: string) => { onChange(v); setOpen(false); setTerm(''); setTimeout(() => btnRef.current?.focus(), 0); };
    const onKey = (e: React.KeyboardEvent) => {
        const pos = selectable.indexOf(active);
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(selectable[Math.min(selectable.length - 1, pos + 1)] ?? active); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(selectable[Math.max(0, pos - 1)] ?? active); }
        else if (e.key === 'Enter') { e.preventDefault(); const it = items[active]; if (it?.o) choose(it.o.value); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btnRef.current?.focus(); } // não fecha o modal junto
    };

    const selected = options.find((o) => o.value === value);

    return (
        <div className={className}>
            {label && <label htmlFor={id} className="field-label">{label}{required && <span className="text-rose-500"> *</span>}</label>}
            <button id={id} ref={btnRef} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
                onClick={() => { setOpen((o) => !o); setTerm(''); }}
                onKeyDown={(e) => {
                    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
                    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || (printable && /\S/.test(e.key)))) {
                        e.preventDefault(); setOpen(true);
                        if (printable) setTimeout(() => setTerm(e.key), 0);
                    } else if (open && printable) {
                        // digitou antes do foco chegar ao campo de busca: não perde a tecla
                        e.preventDefault(); setTerm((t) => t + e.key); inputRef.current?.focus();
                    } else if (open) onKey(e);
                }}
                className={cn('field flex items-center justify-between gap-2 text-left', !selected && 'text-gray-400', open && 'border-primary-500 ring-2 ring-primary-500/30')}>
                <span className="min-w-0 truncate">{selected ? selected.label : (value === '' && clearLabel ? <span className="text-gray-900">{clearLabel}</span> : placeholder)}</span>
                <IconChevronDown className={cn('h-4 w-4 text-gray-400 transition-transform', open && 'rotate-180')} />
            </button>
            {/* campo oculto para validação "required" em formulários */}
            {required && <input tabIndex={-1} aria-hidden="true" className="sr-only" value={value} onChange={() => undefined} required />}

            {open && createPortal(
                <div ref={panelRef} onKeyDown={onKey} role="dialog" aria-label={label || placeholder}
                    className="fixed z-[80] flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl ring-1 ring-black/5 animate-fade-in"
                    style={{ left: pos.left, width: pos.width, maxHeight: pos.maxH, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}>
                    <div className="relative border-b border-gray-100 p-2">
                        <IconSearch className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input ref={inputRef} value={term} onChange={(e) => setTerm(e.target.value)} placeholder={searchPlaceholder}
                            role="combobox" aria-controls={`${id}-list`} aria-expanded="true" aria-activedescendant={`${id}-opt-${active}`}
                            className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2 pl-9 pr-8 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
                        {term && <button onClick={() => setTerm('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700" aria-label="Limpar busca"><IconX className="h-4 w-4" /></button>}
                    </div>
                    <div ref={listRef} id={`${id}-list`} role="listbox" className="flex-1 overflow-y-auto py-1">
                        {items.length === 0 && <p className="px-4 py-6 text-center text-sm text-gray-500">{emptyText}</p>}
                        {items.map((it, i) => it.o ? (
                            <div key={`${it.o.value}-${i}`} id={`${id}-opt-${i}`} data-idx={i} role="option" aria-selected={it.o.value === value}
                                onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(it.o!.value)}
                                className={cn('mx-1 flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2', i === active ? 'bg-primary-50' : '', it.o.value === value && 'font-semibold')}>
                                <span className="mt-0.5 w-4 shrink-0 text-primary-600">{it.o.value === value && <IconCheck className="h-4 w-4" />}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm text-gray-900 break-words"><Highlight text={it.o.label} term={q} /></span>
                                    {it.o.description && <span className="block text-xs text-gray-500 break-words"><Highlight text={it.o.description} term={q} /></span>}
                                </span>
                                {it.o.meta && <span className="shrink-0 text-[11px] text-gray-400">{it.o.meta}</span>}
                            </div>
                        ) : (
                            <p key={`g-${i}`} className="px-4 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-gray-400">{it.group}</p>
                        ))}
                        {totalMatches > maxRender && <p className="px-4 py-2 text-xs text-gray-500">Mostrando {maxRender} de {totalMatches}. Continue digitando para refinar.</p>}
                    </div>
                    {footer && <div className="border-t border-gray-100 bg-gray-50 p-2">{footer(() => setOpen(false), term)}</div>}
                </div>,
                document.body
            )}
        </div>
    );
});
SearchSelect.displayName = 'SearchSelect';
