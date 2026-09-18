import React from 'react';
import { IconChevronLeft, IconChevronRight } from './Icons';

interface PaginationProps { currentPage: number; totalPages: number; onPageChange: (page: number) => void; itemsPerPage: number; totalItems: number; }

export const Pagination: React.FC<PaginationProps> = ({ currentPage, totalPages, onPageChange, itemsPerPage, totalItems }) => {
    if (totalPages <= 1) return null;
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
            <p className="text-sm text-gray-500">Mostrando <b className="text-gray-800">{start}</b>–<b className="text-gray-800">{end}</b> de <b className="text-gray-800">{totalItems}</b></p>
            <nav className="flex items-center gap-1" aria-label="Paginação">
                <button className={btn} onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} aria-label="Anterior"><IconChevronLeft className="h-4 w-4" /></button>
                {pages.map((p, i) => p === '…'
                    ? <span key={`e${i}`} className="px-1 text-gray-400">…</span>
                    : <button key={p} className={`${btn} ${p === currentPage ? '!bg-primary-600 !text-white !border-primary-600' : ''}`} onClick={() => onPageChange(p)}>{p}</button>)}
                <button className={btn} onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} aria-label="Próxima"><IconChevronRight className="h-4 w-4" /></button>
            </nav>
        </div>
    );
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
