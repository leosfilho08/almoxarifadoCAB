/** "Uso e consumo": regras de tela (o servidor confere de novo). */
import { ConsumoDireto } from '../types';

export const consumoVazio = (dataPadrao = ''): ConsumoDireto => ({ sectorId: '', responsavel: '', motivo: '', data: dataPadrao });

export const temConsumo = (itens: { destino?: string }[]) => itens.some((i) => i.destino === 'consumo');
export const qtdConsumo = (itens: { destino?: string }[]) => itens.filter((i) => i.destino === 'consumo').length;

/** Marca todos os itens (ou desmarca todos) de uma vez. */
export const marcarTodos = <T extends { destino?: 'estoque' | 'consumo' }>(itens: T[], destino: 'estoque' | 'consumo'): T[] =>
    itens.map((i) => ({ ...i, destino }));

/** Texto de erro quando falta o setor; vazio quando está tudo certo. */
export const erroConsumo = (itens: { destino?: string }[], consumo: ConsumoDireto): string =>
    temConsumo(itens) && !consumo.sectorId ? 'Escolha o setor que consumiu os itens de "Uso e consumo".' : '';

/** Dados para enviar ao servidor (só quando há item de consumo). */
export const consumoParaEnviar = (itens: { destino?: string }[], consumo: ConsumoDireto) =>
    temConsumo(itens)
        ? { sectorId: consumo.sectorId, responsavel: consumo.responsavel || '', motivo: consumo.motivo || '', ...(consumo.data ? { data: consumo.data } : {}) }
        : undefined;
