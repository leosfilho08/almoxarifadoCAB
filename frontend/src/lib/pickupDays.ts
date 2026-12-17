/**
 * Dias de retirada de material. O administrador define em Configurações (padrão: segunda e quinta);
 * o formulário de pedido, o cartaz do setor e a consulta de estoque leem o mesmo valor.
 */
import { useEffect, useState } from 'react';
import { getPublicInfo } from './api';

export const RETIRADA_PADRAO = [1, 4];
const PLURAL = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** [1,4] → "segundas e quintas-feiras"; [1,3,5] → "segundas, quartas e sextas-feiras"; [2,6] → "terças-feiras e sábados". */
export const retiradaTexto = (dias: number[] = RETIRADA_PADRAO): string => {
    const lista = [...new Set(dias)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
    if (!lista.length) return PLURAL[1] + ' e ' + PLURAL[4] + '-feiras';
    const util = (d: number) => d >= 1 && d <= 5;
    const todosUteis = lista.every(util);
    const nomes = lista.map((d, i) => {
        if (!util(d)) return PLURAL[d];
        // todos dias úteis: "-feiras" só no último; misturado com fim de semana: em cada um
        return PLURAL[d] + (todosUteis ? (i === lista.length - 1 ? '-feiras' : '') : '-feiras');
    });
    return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
};

/** Valor usado por padrão (e nos testes) enquanto a configuração não chega. */
export const RETIRADA_DIAS = retiradaTexto(RETIRADA_PADRAO);

let cache: number[] | null = null;
let pendente: Promise<number[]> | null = null;
const carregar = () => (pendente ||= getPublicInfo().then((r) => (cache = r.retiradaDias?.length ? r.retiradaDias : RETIRADA_PADRAO)).catch(() => RETIRADA_PADRAO).finally(() => { pendente = null; }));
/** Depois de salvar nas configurações, outras telas passam a ver o novo valor. */
export const atualizarRetiradaEmCache = (dias: number[]) => { cache = dias; };

/** Texto dos dias de retirada ("segundas e quintas-feiras") vindo da configuração do sistema. */
export const useRetiradaTexto = (): string => {
    const [dias, setDias] = useState<number[]>(cache || RETIRADA_PADRAO);
    useEffect(() => { let vivo = true; carregar().then((d) => vivo && setDias(d)); return () => { vivo = false; }; }, []);
    return retiradaTexto(dias);
};
