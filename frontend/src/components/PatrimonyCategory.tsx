import React from 'react';
import { categoriaDoBem, CategoriaVisual } from '../lib/patrimonyCategory';

export const CategoryIcon: React.FC<{ cat: CategoriaVisual; className?: string }> = ({ cat, className = 'h-4 w-4' }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: cat.svg }} />
);

/** Selo da categoria (ícone + nome). Cores por estilo inline: valem no tema claro e no escuro. */
export const CategoryBadge: React.FC<{ bem?: { classification?: string; name?: string } | string; title?: string; compact?: boolean; className?: string }> = ({ bem, title, compact, className = '' }) => {
    const cat = categoriaDoBem(bem as any);
    const nome = title || (typeof bem === 'string' ? bem : bem?.classification) || cat.label;
    return (
        <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${className}`}
            style={{ color: cat.color, background: `${cat.color}1f`, border: `1px solid ${cat.color}40` }} title={nome} data-categoria={cat.key}>
            <CategoryIcon cat={cat} className="h-3.5 w-3.5" />
            {!compact && <span className="truncate">{cat.label}</span>}
        </span>
    );
};
