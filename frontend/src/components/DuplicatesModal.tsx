import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Spinner, EmptyState } from './ui/Common';
import { getDuplicates, mergeProducts, markDistinct, apiFetch } from '../lib/api';
import { brl } from '../lib/format';
import { cn } from './ui/cn';
import { useConfirm } from './ui/ConfirmProvider';

/**
 * Revisar duplicados: grupos de produtos com nome idêntico ou muito parecido.
 * Para cada grupo: MESCLAR (fica um só, com o histórico e o estoque somados),
 * RENOMEAR (são produtos diferentes, mas os nomes confundem) ou marcar
 * "NÃO SÃO O MESMO PRODUTO" (o grupo não volta a aparecer).
 */
export const DuplicatesModal: React.FC<{ isOpen: boolean; onClose: () => void; onDone: () => void }> = ({ isOpen, onClose, onDone }) => {
    const confirm = useConfirm();
    const [grupos, setGrupos] = useState<any[] | null>(null);
    const [rigor, setRigor] = useState(0.75);
    const [escolhas, setEscolhas] = useState<Record<number, { manter: string; mesclar: Set<string> }>>({});
    const [nomes, setNomes] = useState<Record<string, string>>({});
    const [ocupado, setOcupado] = useState<number | null>(null);

    const carregar = (lim = rigor) => {
        setGrupos(null);
        getDuplicates(lim).then((g) => {
            setGrupos(g);
            // sugestão: manter o mais usado (notas + pedidos); mesclar os demais com a mesma unidade
            const e: Record<number, any> = {};
            g.forEach((grupo, i) => {
                const manter = grupo.produtos[0];
                // só pré-marca o que é praticamente igual (≥ 90%) e na mesma unidade — o resto, quem revisa decide
                e[i] = { manter: manter.id, mesclar: new Set(grupo.produtos.slice(1)
                    .filter((p: any) => p.semelhanca >= 0.9 && p.unit === manter.unit && p.unitsPerPack === manter.unitsPerPack).map((p: any) => p.id)) };
            });
            setEscolhas(e); setNomes({});
        }).catch((err) => toast.error(err.message));
    };
    useEffect(() => { if (isOpen) carregar(); }, [isOpen]); // eslint-disable-line

    const atualizar = (i: number, fn: (e: { manter: string; mesclar: Set<string> }) => void) =>
        setEscolhas((prev) => { const c = { manter: prev[i].manter, mesclar: new Set(prev[i].mesclar) }; fn(c); return { ...prev, [i]: c }; });

    const mesclar = async (i: number) => {
        const e = escolhas[i]; const g = grupos![i];
        const alvo = g.produtos.find((p: any) => p.id === e.manter);
        const outros = g.produtos.filter((p: any) => e.mesclar.has(p.id) && p.id !== e.manter);
        if (!outros.length) return;
        if (!(await confirm({ title: `Mesclar em "${alvo.name}"?`, message: `${outros.map((o: any) => `• ${o.name} (${o.quantity} ${o.unit})`).join('\n')}\nO estoque é somado e as notas, pedidos e contagens passam para "${alvo.name}".\nOs outros saem do catálogo. Esta operação não pode ser desfeita.`, confirmLabel: 'Mesclar' }))) return;
        setOcupado(i);
        try {
            const r = await mergeProducts(e.manter, outros.map((o: any) => o.id));
            toast.success(`Mesclado: ${r.mesclados.length} produto(s) em "${r.mantido}". Estoque: ${r.estoqueFinal.quantity}.`);
            onDone(); carregar();
        } catch (err: any) { toast.error(err.message, { duration: 8000 }); } finally { setOcupado(null); }
    };

    const diferentes = async (i: number) => {
        const g = grupos![i];
        setOcupado(i);
        try {
            const [primeiro, ...resto] = g.produtos.map((p: any) => p.id);
            await markDistinct(primeiro, resto);
            for (let a = 1; a < resto.length; a++) await markDistinct(resto[a - 1], resto.slice(a));
            toast.success('Marcados como produtos diferentes. O grupo não volta a aparecer.');
            carregar();
        } catch (err: any) { toast.error(err.message); } finally { setOcupado(null); }
    };

    const renomear = async (p: any) => {
        const novo = (nomes[p.id] || '').trim();
        if (!novo || novo === p.name) return;
        try {
            const atual = await apiFetch(`/products/${p.id}`);
            await apiFetch(`/products/${p.id}`, { method: 'PUT', body: JSON.stringify({
                name: novo, description: atual.description, category: atual.category?.id || atual.category?._id || atual.category, quantity: atual.quantity, unit: atual.unit, price: atual.price,
                barcode: atual.barcode || '', fractionUnit: atual.fractionUnit || '', unitsPerPack: atual.unitsPerPack || 1, looseQuantity: atual.looseQuantity || 0,
                reorderPoint: atual.reorderPoint ?? null,
            }) });
            toast.success(`Renomeado para "${novo}".`); onDone(); carregar();
        } catch (err: any) { toast.error(err.message); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="xl" title="Revisar duplicados"
            subtitle="Produtos com nome idêntico ou muito parecido. Mescle os que são o mesmo item, renomeie os que são diferentes mas confundem, ou marque que não são o mesmo produto."
            footer={<div className="flex justify-between items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-gray-600">Rigor da busca:
                    <select className="field !w-auto !py-1" value={rigor} onChange={(e) => { const v = Number(e.target.value); setRigor(v); carregar(v); }}>
                        <option value={0.9}>Só quase idênticos</option><option value={0.75}>Parecidos (recomendado)</option><option value={0.6}>Amplo</option>
                    </select>
                </label>
                <Button variant="secondary" onClick={onClose}>Fechar</Button>
            </div>}>
            {!grupos ? <Spinner label="Procurando duplicados no catálogo..." /> : !grupos.length ? (
                <EmptyState title="Nenhum duplicado encontrado" description="O catálogo está sem nomes idênticos ou muito parecidos neste rigor." />
            ) : (
                <div className="space-y-4">
                    <p className="text-sm font-semibold text-gray-700">{grupos.length} grupo(s) para revisar</p>
                    {grupos.map((g, i) => {
                        const e = escolhas[i]; if (!e) return null;
                        const alvo = g.produtos.find((p: any) => p.id === e.manter);
                        return (
                            <div key={i} className="rounded-2xl border border-gray-200 bg-white">
                                <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2.5">
                                    <Badge variant={g.identicos || g.temIdenticos ? 'danger' : 'warning'}>
                                        {g.identicos ? 'Nomes idênticos' : g.temIdenticos ? 'Contém nomes idênticos' : 'Nomes parecidos'}
                                    </Badge>
                                    {!g.mesmaUnidade && <Badge variant="secondary">unidades diferentes — padronize antes de mesclar</Badge>}
                                </div>
                                <div className="divide-y divide-gray-100">
                                    {g.produtos.map((p: any) => {
                                        const compativel = p.unit === alvo?.unit && p.unitsPerPack === alvo?.unitsPerPack;
                                        const ehAlvo = p.id === e.manter;
                                        return (
                                            <div key={p.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-2.5', ehAlvo && 'bg-emerald-50/60')}>
                                                <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 w-20">
                                                    <input type="radio" name={`manter-${i}`} className="accent-emerald-600" checked={ehAlvo}
                                                        onChange={() => atualizar(i, (c) => { c.manter = p.id; c.mesclar.delete(p.id); })} /> Manter
                                                </label>
                                                <label className={cn('flex items-center gap-1.5 text-xs font-bold w-20', compativel && !ehAlvo ? 'text-gray-700' : 'text-gray-300')}>
                                                    <input type="checkbox" className="accent-primary-600" disabled={ehAlvo || !compativel} checked={!ehAlvo && e.mesclar.has(p.id)}
                                                        onChange={(ev) => atualizar(i, (c) => { ev.target.checked ? c.mesclar.add(p.id) : c.mesclar.delete(p.id); })} /> Mesclar
                                                </label>
                                                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                                                    {p.thumbUrl ? <img src={p.thumbUrl} alt="" className="h-full w-full object-contain" /> : null}
                                                </div>
                                                <div className="min-w-[180px] flex-1">
                                                    <input aria-label={`Nome de ${p.name}`} className="w-full rounded-md border border-transparent px-1 py-0.5 font-semibold text-gray-900 hover:border-gray-300 focus:border-primary-400"
                                                        value={nomes[p.id] ?? p.name} onChange={(ev) => setNomes({ ...nomes, [p.id]: ev.target.value })} />
                                                    <p className="px-1 text-xs text-gray-500">{p.category} · {p.description && p.description !== p.name ? `${p.description} · ` : ''}{p.barcode ? `EAN ${p.barcode}` : 'sem código de barras'}</p>
                                                </div>
                                                {!ehAlvo && (
                                                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', p.semelhanca >= 0.9 ? 'bg-rose-100 text-rose-800' : 'bg-gray-100 text-gray-600')}
                                                        title="Semelhança com o produto marcado para manter">{Math.round(p.semelhanca * 100)}%</span>
                                                )}
                                                <div className="text-right text-sm">
                                                    <p className="font-bold">{p.quantity} {p.unit}{p.looseQuantity ? ` + ${p.looseQuantity} ${p.fractionUnit}` : ''}</p>
                                                    <p className="text-xs text-gray-500">{p.usoNotas} nota(s) · {p.usoPedidos} pedido(s) · {brl(p.price)}</p>
                                                </div>
                                                {nomes[p.id] !== undefined && nomes[p.id] !== p.name && (
                                                    <Button size="sm" variant="outline" onClick={() => renomear(p)}>Salvar nome</Button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-4 py-2.5">
                                    <Button size="sm" variant="ghost" onClick={() => diferentes(i)} disabled={ocupado === i}>Não são o mesmo produto</Button>
                                    <Button size="sm" onClick={() => mesclar(i)} loading={ocupado === i} disabled={![...e.mesclar].some((id) => id !== e.manter)}>
                                        Mesclar {[...e.mesclar].filter((id) => id !== e.manter).length} em “{alvo?.name}”
                                    </Button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </Modal>
    );
};
