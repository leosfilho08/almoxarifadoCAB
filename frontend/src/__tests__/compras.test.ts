import { describe, it, expect } from 'vitest';
import { diasParaChegar, textoPrazo, filtrarSolicitacoes, contarEtapas, FILTROS_VAZIOS, rotuloStatus } from '../lib/compras';

const hoje = new Date(2026, 11, 18, 15, 0, 0);   // 18/12/2026, hora local
const base = { description: '', requestedBy: { name: 'Maria Souza' }, sectorId: { name: 'Secretaria' } };
const lista = [
    { ...base, id: '1', number: 'SC-2026-0001', name: 'Papel A4', status: 'Pendente', urgency: 'Normal', category: 'Uso/Consumo' },
    { ...base, id: '2', number: 'SC-2026-0012', name: 'Cabo HDMI', status: 'Comprada', urgency: 'Urgente', category: 'Suprimentos', purchaseMode: 'online', store: 'Kalunga', trackingCode: 'BR123', expectedArrival: '2026-12-15T12:00:00.000Z' },
    { ...base, id: '3', number: 'SC-2026-0013', name: 'Projetor Epson', status: 'Aprovada', urgency: 'Baixa', category: 'Bens' },
    { ...base, id: '4', number: 'SC-2026-0014', name: 'Caneta azul', status: 'Chegou', urgency: 'Normal' },
    { ...base, id: '5', number: 'SC-2026-0015', name: 'Cola', status: 'Retirada', urgency: 'Normal' },
];

describe('prazo da compra', () => {
    it('conta dias do calendário até a previsão', () => {
        expect(diasParaChegar('2026-12-22T12:00:00.000Z', hoje)).toBe(4);
        expect(diasParaChegar('2026-12-18T12:00:00.000Z', hoje)).toBe(0);
        expect(diasParaChegar('2026-12-15T12:00:00.000Z', hoje)).toBe(-3);
        expect(diasParaChegar(null, hoje)).toBeNull();
    });
    it('escreve o prazo em português', () => {
        expect(textoPrazo(0)).toBe('chega hoje'); expect(textoPrazo(1)).toBe('chega amanhã'); expect(textoPrazo(4)).toBe('chega em 4 dias');
        expect(textoPrazo(-1)).toBe('atrasada 1 dia'); expect(textoPrazo(-3)).toBe('atrasada 3 dias'); expect(textoPrazo(null)).toBe('');
    });
});

describe('busca e filtros das solicitações', () => {
    const f = (o: object) => filtrarSolicitacoes(lista, { ...FILTROS_VAZIOS, ...o }, hoje).map((r) => r.id);
    it('acha pelo código completo, parcial ou só pelo número', () => {
        expect(f({ busca: 'SC-2026-0012' })).toEqual(['2']);
        expect(f({ busca: 'sc-2026-001' })).toEqual(['2', '3', '4', '5']);
        expect(f({ busca: '12' })).toEqual(['2']);
        expect(f({ busca: '1' })).toEqual(['1']);
    });
    it('acha por item, quem pediu, setor, loja e rastreio, sem acento', () => {
        expect(f({ busca: 'projetor' })).toEqual(['3']);
        expect(f({ busca: 'secretaria maria' })).toEqual(['1', '2', '3', '4', '5']);
        expect(f({ busca: 'kalunga' })).toEqual(['2']);
        expect(f({ busca: 'br123' })).toEqual(['2']);
    });
    it('filtra por situação, categoria, urgência, modalidade e atrasadas', () => {
        expect(f({ status: 'abertas' })).toEqual(['1', '2', '3', '4']);
        expect(f({ status: 'Retirada' })).toEqual(['5']);
        expect(f({ categoria: 'Bens' })).toEqual(['3']);
        expect(f({ categoria: 'Uso/Consumo' })).toEqual(['1', '4', '5']);   // sem categoria = Uso/Consumo (registros antigos)
        expect(f({ urgencia: 'Urgente' })).toEqual(['2']);
        expect(f({ modalidade: 'online' })).toEqual(['2']);
        expect(f({ soAtrasadas: true })).toEqual(['2']);
    });
});

describe('painel de etapas', () => {
    it('conta o que cada pessoa precisa fazer', () => {
        expect(contarEtapas(lista)).toEqual({ autorizar: 1, comprar: 1, caminho: 1, retirar: 1 });
        expect(rotuloStatus('Aprovada')).toBe('Autorizada'); expect(rotuloStatus('Recusada')).toBe('Não autorizada');
    });
});
