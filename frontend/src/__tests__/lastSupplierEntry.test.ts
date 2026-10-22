import { describe, it, expect } from 'vitest';
import { ultimaNotaDoFornecedor, itensParaRepetir } from '../lib/lastSupplierEntry';

const notas: any[] = [
    { id: 'n1', supplierId: { id: 'f1' }, invoiceNumber: '10', issueDate: '2026-08-01', items: [{ productId: { id: 'p1' }, quantity: 5, price: 20 }] },
    { id: 'n2', supplierId: { id: 'f1' }, invoiceNumber: '11', issueDate: '2026-09-01', items: [{ productId: { id: 'p1' }, quantity: 8, price: 21 }, { productId: { id: 'p9' }, quantity: 1, price: 3 }] },
    { id: 'n3', supplierId: { id: 'f2' }, invoiceNumber: '99', issueDate: '2026-10-01', items: [] },
];
const produtos: any[] = [{ id: 'p1', name: 'Papel A4' }, { id: 'p9', name: 'Antigo', isActive: false }];

describe('Repetir última nota do fornecedor', () => {
    it('escolhe a nota mais recente daquele fornecedor', () => {
        expect(ultimaNotaDoFornecedor(notas, 'f1')?.invoiceNumber).toBe('11');
    });
    it('ao editar uma nota, não sugere ela mesma', () => {
        expect(ultimaNotaDoFornecedor(notas, 'f1', 'n2')?.invoiceNumber).toBe('10');
    });
    it('usa o cadastro atual e deixa de fora produtos inativos', () => {
        const r = itensParaRepetir(ultimaNotaDoFornecedor(notas, 'f1'), produtos);
        expect(r.itens).toHaveLength(1);
        expect(r.itens[0]).toMatchObject({ quantity: 8, price: 21, unitType: 'pack' });
        expect(r.ignorados).toBe(1);
    });
});
