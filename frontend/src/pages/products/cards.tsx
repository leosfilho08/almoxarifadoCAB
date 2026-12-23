/** Peças visuais da lista de produtos (miniatura, imagem do cartão, selo de estoque). */

import React from 'react';
import { Badge } from '../../components/ui/Badge';
import { emojiDoProduto } from '../../lib/emojiProduto';
import { Product } from '../../types';
import { stockEquivalent } from '../../lib/units';

export type StockFilter = 'all' | 'in' | 'low' | 'out';

/** Miniatura do produto na lista (carrega só quando aparece na tela). */
export const Miniatura: React.FC<{ p: Product }> = ({ p }) => (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
        {p.photo?.thumbUrl
            ? <img src={p.photo.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
            : <div className="flex h-full w-full items-center justify-center bg-gray-50 text-xl" title="Sem foto — emoji provisório" aria-hidden="true">{emojiDoProduto(p.name, p.category?.name) || <span className="text-[9px] font-semibold uppercase text-gray-300">sem foto</span>}</div>}
    </div>
);
export type SortKey = 'name' | 'stock-asc' | 'stock-desc' | 'value-desc' | 'category';
export const LOW_KEY = 'gap-low-stock';

/** Situação do estoque considerando embalagens fechadas + unidades avulsas. */
export const stockStatus = (p: Product, threshold: number): 'out' | 'low' | 'ok' => {
    const eq = stockEquivalent(p);
    if (eq <= 0) return 'out';
    // ponto de reposição do próprio produto; sem ele, o limite geral
    if (eq <= (p.reorderPoint ?? threshold - 1)) return 'low';
    return 'ok';
};

/** Cor estável por categoria para o fundo do produto sem foto. */
export const MATIZES = [24, 200, 160, 262, 340, 45, 190, 12];
export const matizDe = (txt: string) => { let h = 0; for (const c of txt) h = (h * 31 + c.charCodeAt(0)) >>> 0; return MATIZES[h % MATIZES.length]; };
export const iniciais = (nome: string) => nome.split(/\s+/).filter((w) => w.length > 2 || /\d/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || nome.slice(0, 2).toUpperCase();

/** Imagem do cartão: foto do produto ou ilustração com iniciais na cor da categoria. */
export const ImagemCartao: React.FC<{ p: Product; categoria: string }> = ({ p, categoria }) => {
    const h = matizDe(categoria);
    const emoji = emojiDoProduto(p.name, categoria);
    return p.photo?.url
        ? <img src={p.photo.url} alt={p.name} loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-105" />
        : <div className="ph-art flex h-full w-full items-center justify-center" style={{ ['--h' as any]: h }} aria-hidden="true">
            {emoji
                ? <span className="select-none text-6xl drop-shadow-sm transition-transform duration-500 group-hover:scale-110" role="img" aria-label="Ilustração provisória do produto">{emoji}</span>
                : <span className="ph-art-txt text-4xl font-black tracking-tight">{iniciais(p.name)}</span>}
        </div>;
};

export const StatusBadge: React.FC<{ status: 'out' | 'low' | 'ok' }> = ({ status }) =>
    status === 'out' ? <Badge variant="danger">Sem estoque</Badge>
        : status === 'low' ? <Badge variant="warning">Baixo</Badge>
            : <Badge variant="success">Em estoque</Badge>;
