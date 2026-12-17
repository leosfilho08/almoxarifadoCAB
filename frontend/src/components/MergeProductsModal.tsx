import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { cn } from './ui/cn';
import { useData } from '../context/DataContext';
import { mergeProducts } from '../lib/api';
import { describeStock } from '../lib/units';
import { previaMesclagem } from '../lib/mergePreview';
import { brl } from '../lib/format';
import type { Product } from '../types';

/**
 * Mesclar dois cadastros do mesmo item. Quem escolhe qual cadastro permanece é a pessoa;
 * o estoque soma e TODAS as notas fiscais (e pedidos/contagens) dos dois passam para o que fica.
 */
export const MergeProductsModal: React.FC<{
    atual: Product; outro: Product; onClose: () => void; onMerged: (mantido: Product) => void;
}> = ({ atual, outro, onClose, onMerged }) => {
    const { productEntries, refresh } = useData();
    const [manterId, setManterId] = useState(outro.id);   // por padrão fica o já existente (normalmente o que tem histórico)
    const [busy, setBusy] = useState(false);

    const notasPorProduto = useMemo(() => {
        const m = new Map<string, Set<string>>();
        for (const e of productEntries || []) for (const it of (e as any).items || []) {
            const id = String(it.productId?.id || it.productId?._id || it.productId || '');
            if (!id) continue;
            if (!m.has(id)) m.set(id, new Set());
            m.get(id)!.add(String((e as any).id || (e as any)._id));
        }
        return m;
    }, [productEntries]);
    const notasDe = (id: string) => notasPorProduto.get(id) || new Set<string>();

    const manter = manterId === atual.id ? atual : outro;
    const sai = manterId === atual.id ? outro : atual;
    const previa = previaMesclagem(manter, sai, notasDe);

    const confirmar = async () => {
        setBusy(true);
        try {
            const r = await mergeProducts(manter.id, [sai.id]);
            toast.success(`"${sai.name}" foi mesclado em "${r.mantido}". Notas, pedidos e estoque ficaram no produto que permanece.`, { duration: 6000 });
            await refresh(['products', 'productEntries', 'orders'] as any);
            onMerged(manter);
        } catch (e: any) { toast.error(e.message || 'Não foi possível mesclar.', { duration: 9000 }); }
        finally { setBusy(false); }
    };

    const Cartao = ({ p, titulo }: { p: Product; titulo: string }) => {
        const ativo = manterId === p.id;
        return (
            <label className={cn('flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 p-3 transition', ativo ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 bg-white hover:border-gray-300')}>
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
                    <input type="radio" name="manter" className="accent-emerald-600" checked={ativo} onChange={() => setManterId(p.id)} />
                    {titulo}{ativo && <span className="ml-auto rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">FICA</span>}
                </span>
                <span className="break-words text-sm font-bold leading-snug text-gray-900">{p.name}</span>
                <span className="text-xs text-gray-500">{p.category?.name || 'Sem categoria'} · {brl(p.price || 0)}</span>
                <span className="text-xs text-gray-700">Estoque: <b>{describeStock(p)}</b></span>
                <span className="text-xs text-gray-700">Notas fiscais: <b>{notasDe(p.id).size}</b></span>
            </label>
        );
    };

    return (
        <Modal isOpen onClose={busy ? () => {} : onClose} size="lg" title="Mesclar produtos semelhantes"
            subtitle="Escolha qual cadastro permanece. O outro deixa de existir no catálogo, mas nada se perde: o estoque soma e todas as notas fiscais passam para o que fica."
            footer={<div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button>
                <Button onClick={confirmar} disabled={busy || !previa.mesmaUnidade}>{busy ? 'Mesclando…' : `Mesclar em “${manter.name.length > 28 ? manter.name.slice(0, 27) + '…' : manter.name}”`}</Button>
            </div>}>
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Cartao p={outro} titulo="Cadastro existente" />
                    <Cartao p={atual} titulo="Produto que você está editando" />
                </div>
                {previa.mesmaUnidade ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                        <p className="font-bold">Resultado: “{manter.name}”</p>
                        <p>Estoque final: <b>{previa.quantity} {manter.unit}{previa.looseQuantity ? ` + ${previa.looseQuantity} ${manter.fractionUnit}` : ''}</b> · Notas fiscais ligadas: <b>{previa.notasFinal}</b></p>
                        <p className="mt-1 text-xs">As alterações não salvas do formulário de edição não entram na mesclagem.</p>
                    </div>
                ) : (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                        <b>As unidades são diferentes</b> (“{manter.unit}” e “{sai.unit}”). Padronize as unidades dos dois cadastros antes de mesclar, para o estoque não ficar errado.
                    </div>
                )}
                <p className="text-xs text-gray-500">Esta operação não pode ser desfeita. Se houver contagem de inventário em andamento com esses produtos, o sistema pede para concluí-la antes.</p>
            </div>
        </Modal>
    );
};
