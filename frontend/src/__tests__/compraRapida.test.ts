import { describe, it, expect } from 'vitest';
import { paraRascunho, semConteudo, EstadoNota } from '../lib/entryDraft';

const base: EstadoNota = { invoiceNumber: '', supplierId: '', issueDate: '2026-12-16', notes: '', discount: 0, documentTotal: '', accessKey: '', documentType: 'Manual', items: [] };

describe('Compra rápida no rascunho', () => {
    it('guarda o modo e o setor mesmo antes de ter itens', () => {
        const r: any = paraRascunho({ ...base, compraRapida: true, consumo: { sectorId: 'setor1', responsavel: 'Ana', motivo: '', data: '' } });
        expect(r.compraRapida).toBe(true);
        expect(r.consumo.sectorId).toBe('setor1');
    });
    it('nota comum não leva o modo nem consumo sem item de consumo', () => {
        const r: any = paraRascunho({ ...base, consumo: { sectorId: 'setor1', responsavel: '', motivo: '', data: '' } });
        expect(r.compraRapida).toBeUndefined();
        expect(r.consumo).toBeUndefined();
    });
    it('sem nada preenchido continua "sem conteúdo" (não cria rascunho vazio)', () => {
        expect(semConteudo({ ...base, compraRapida: true })).toBe(true);
    });
});
