import React from 'react';
import { IconChevronLeft, IconChevronRight } from './Icons';

interface PaginationProps {
    currentPage: number; totalPages: number; onPageChange: (page: number) => void; itemsPerPage: number; totalItems: number;
    /** Opcional: permite escolher quantos itens por página */
    onPerPageChange?: (n: number) => void; perPageOptions?: number[];
}

export const Pagination: React.FC<PaginationProps> = ({ currentPage, totalPages, onPageChange, itemsPerPage, totalItems, onPerPageChange, perPageOptions = [20, 50, 100] }) => {
    if (totalPages <= 1 && !onPerPageChange) return null;
    if (totalItems === 0) return null;
    const start = (currentPage - 1) * itemsPerPage + 1;
    const end = Math.min(currentPage * itemsPerPage, totalItems);
    const btn = 'inline-flex items-center justify-center h-9 min-w-9 px-2 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed';

    const pages: (number | '…')[] = [];
    for (let p = 1; p <= totalPages; p++) {
        if (p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1) pages.push(p);
        else if (pages[pages.length - 1] !== '…') pages.push('…');
    }

    return (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-1 py-3">
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
                <p>Mostrando <b className="text-gray-800">{start}</b>–<b className="text-gray-800">{end}</b> de <b className="text-gray-800">{totalItems}</b></p>
                {onPerPageChange && (
                    <label className="flex items-center gap-1.5 text-xs">Por página
                        <select className="field !w-auto !py-1 !px-2" value={itemsPerPage} onChange={(e) => onPerPageChange(Number(e.target.value))}>
                            {perPageOptions.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </label>
                )}
            </div>
            {totalPages > 1 && <nav className="flex items-center gap-1" aria-label="Paginação">
                <button className={btn} onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} aria-label="Anterior"><IconChevronLeft className="h-4 w-4" /></button>
                {pages.map((p, i) => p === '…'
                    ? <span key={`e${i}`} className="px-1 text-gray-400">…</span>
                    : <button key={p} className={`${btn} ${p === currentPage ? '!bg-primary-600 !text-white !border-primary-600' : ''}`} onClick={() => onPageChange(p)}>{p}</button>)}
                <button className={btn} onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} aria-label="Próxima"><IconChevronRight className="h-4 w-4" /></button>
            </nav>}
        </div>
    );
};

/** Barra compacta para o topo das listas: "1–20 de 323 · ‹ 1/17 ›" */
export const PageBar: React.FC<{ page: number; totalPages: number; perPage: number; total: number; onPageChange: (p: number) => void; label?: string }> = ({ page, totalPages, perPage, total, onPageChange, label = 'registros' }) => {
    if (!total) return null;
    const start = (page - 1) * perPage + 1;
    const end = Math.min(page * perPage, total);
    const btn = 'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40';
    return (
        <div className="flex items-center justify-between gap-2 text-sm text-gray-600">
            <span><b className="text-gray-900">{start}–{end}</b> de <b className="text-gray-900">{total}</b> {label}</span>
            {totalPages > 1 && (
                <span className="flex items-center gap-1.5">
                    <button className={btn} onClick={() => onPageChange(page - 1)} disabled={page === 1} aria-label="Página anterior"><IconChevronLeft className="h-4 w-4" /></button>
                    <span className="min-w-[56px] text-center text-xs font-semibold">{page} / {totalPages}</span>
                    <button className={btn} onClick={() => onPageChange(page + 1)} disabled={page === totalPages} aria-label="Próxima página"><IconChevronRight className="h-4 w-4" /></button>
                </span>
            )}
        </div>
    );
};

/** Quantidade por página lembrada no navegador. */
export const usePerPage = (key: string, initial = 20) => {
    const [perPage, setPerPageState] = React.useState(() => Number(localStorage.getItem(`gap-perpage-${key}`)) || initial);
    const setPerPage = (n: number) => { localStorage.setItem(`gap-perpage-${key}`, String(n)); setPerPageState(n); };
    return [perPage, setPerPage] as const;
};

/** Hook de paginação simples. */
export const usePagination = <T,>(items: T[], perPage: number, resetKey?: unknown) => {
    const [page, setPage] = React.useState(1);
    React.useEffect(() => setPage(1), [resetKey]);
    const totalPages = Math.max(1, Math.ceil(items.length / perPage));
    const safe = Math.min(page, totalPages);
    const pageItems = React.useMemo(() => items.slice((safe - 1) * perPage, safe * perPage), [items, safe, perPage]);
    return { page: safe, setPage, totalPages, pageItems, perPage, total: items.length };
};
