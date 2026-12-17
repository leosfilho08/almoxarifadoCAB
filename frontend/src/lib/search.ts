import { normalize } from './format';

/** Texto de busca de um produto: nome, descrição, detalhes e APELIDOS (ex.: achar "saco alvejado" digitando "pano de chão"). */
export const produtoTexto = (p: { name?: string; description?: string; details?: string; aliases?: string[] }, extra = ''): string =>
    normalize(`${p.name || ''} ${p.description || ''} ${p.details || ''} ${(p.aliases || []).join(' ')} ${extra}`);

/** Apelido que casou com a busca (para mostrar "pano de chão" quando foi ele que achou o item). */
export const apelidoEncontrado = (p: { aliases?: string[] }, termoNormalizado: string): string | null =>
    termoNormalizado ? (p.aliases || []).find((a) => normalize(a).includes(termoNormalizado)) || null : null;
