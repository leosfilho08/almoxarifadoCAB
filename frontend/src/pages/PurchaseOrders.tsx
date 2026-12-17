import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { PageHeader, EmptyState, Segmented, Spinner, useDebounced } from '../components/ui/Common';
import { IconCart, IconPrint, IconSearch } from '../components/ui/Icons';
import { Pagination, usePagination } from '../components/ui/Pagination';
import * as api from '../lib/api';
import { brl, dateBR, normalize } from '../lib/format';
import { printHtml, reportHeader, htmlTable, escapeHtml } from '../lib/print';
import { cn } from '../components/ui/cn';

type Aba = 'abertos' | 'Rascunho' | 'Recebido' | 'Cancelado' | 'todos';
const COR: Record<string, any> = { Rascunho: 'secondary', Enviado: 'info', Parcial: 'warning', Recebido: 'success', Cancelado: 'danger' };
const SITUACAO: Record<string, { texto: string; cor: any }> = {
    completo: { texto: 'Completo', cor: 'success' }, parcial: { texto: 'Veio menos', cor: 'warning' }, nao_chegou: { texto: 'Não chegou', cor: 'danger' },
    a_mais: { texto: 'Veio a mais', cor: 'info' }, fora_do_pedido: { texto: 'Fora do pedido', cor: 'indigo' },
};
/** Datas de nota e previsão são só dia (meia-noite UTC): sem isso aparecem um dia antes. */
const dia = (d: any) => dateBR(d, { timeZone: 'UTC' });
const num = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString('pt-BR');

/** Imprime o pedido de compra para enviar ao fornecedor. */
export const imprimirPedidoDeCompra = (po: any) => {
    const f = po.supplierId || {};
    printHtml({
        title: `Pedido de compra ${po.number}`, landscape: false,
        bodyHtml: `${reportHeader(`Pedido de compra ${po.number}`, `Emitido em ${dateBR(po.createdAt)}${po.expectedDate ? ` · entrega prevista ${dia(po.expectedDate)}` : ''}`)}
          <p><b>Fornecedor:</b> ${escapeHtml(f.tradeName || f.name || '')}${f.cnpj ? ` · CNPJ ${escapeHtml(f.cnpj)}` : ''}<br/>
          ${escapeHtml([f.contactPerson, f.phone, f.email].filter(Boolean).join(' · '))}</p>
          ${htmlTable(['Produto', 'Unid.', 'Quantidade', 'Preço combinado', 'Valor'],
            po.items.map((i: any) => [i.productId?.name || 'Produto removido', i.productId?.unit || '', num(i.quantity), brl(i.price), brl(i.quantity * i.price)]),
            { align: ['l', 'c', 'r', 'r', 'r'], footer: ['', '', '', 'TOTAL', brl(po.total)] })}
          ${po.notes ? `<p><b>Observações:</b> ${escapeHtml(po.notes)}</p>` : ''}
          <p style="margin-top:28px;font-size:12px;color:#6b7280">Pedimos que a nota fiscal acompanhe a entrega e traga o número deste pedido (${escapeHtml(po.number)}).</p>`,
    });
};

/** Conciliação: o que o pedido pedia × o que chegou nas notas. */
const Conciliacao: React.FC<{ po: any; onChanged: () => void }> = ({ po, onChanged }) => {
    const [d, setD] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const confirmar = useConfirm();
    const carregar = useCallback(() => api.getPurchaseOrderComparison(po.id).then(setD).catch((e) => toast.error(e.message)), [po.id]);
    useEffect(() => { carregar(); }, [carregar]);
    if (!d) return <Spinner label="Comparando..." />;
    const agir = async (fn: () => Promise<any>, ok: string) => {
        setBusy(true);
        try { await fn(); toast.success(ok); await carregar(); onChanged(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };
    const r = d.resumo;
    return (
        <div className="space-y-3" data-testid="conciliacao">
            <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-gray-900">Pedido × nota fiscal</h4>
                {d.notas.map((n: any) => (
                    <span key={n.id} className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-xs">
                        NF {n.invoiceNumber} · {dia(n.issueDate)}
                        <button type="button" className="font-bold text-rose-600 hover:underline" disabled={busy}
                            onClick={async () => { if (await confirmar({ title: 'Desfazer conciliação', message: `Desligar a NF ${n.invoiceNumber} deste pedido? O estoque não muda; só a conferência.` })) agir(() => api.unreconcilePurchaseOrder(po.id, n.id), 'Conciliação desfeita'); }}>desfazer</button>
                    </span>
                ))}
            </div>
            {d.notas.length > 0 && (
                <>
                    <p className="text-sm text-gray-600">
                        {r.pendentes === 0 ? 'Tudo o que foi pedido chegou.' : `${r.pendentes} item(ns) ainda pendente(s).`}
                        {r.comDiferencaDePreco > 0 && <> · <b className="text-amber-700">{r.comDiferencaDePreco} com preço diferente do combinado</b></>}
                        {r.foraDoPedido > 0 && <> · {r.foraDoPedido} fora do pedido</>}
                        {' '}· pedido {brl(r.valorPedido)} × nota {brl(r.valorNota)}
                    </p>
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="table-base">
                            <thead><tr><th>Produto</th><th className="!text-right">Pedido</th><th className="!text-right">Chegou</th><th className="!text-right">Diferença</th>
                                <th className="!text-right">Preço combinado</th><th className="!text-right">Preço na nota</th><th>Situação</th></tr></thead>
                            <tbody>
                                {d.linhas.map((l: any) => (
                                    <tr key={l.productId} className={cn(l.situacao === 'nao_chegou' && 'bg-rose-50/60', l.precoDiverge && 'bg-amber-50/60')}>
                                        <td className="font-medium text-gray-900 break-words">{l.nome || 'Produto'}</td>
                                        <td className="text-right">{num(l.pedido)} <span className="text-xs text-gray-500">{l.unidade}</span></td>
                                        <td className="text-right font-bold">{num(l.recebido)}</td>
                                        <td className={cn('text-right', l.diferenca < 0 ? 'text-rose-600' : l.diferenca > 0 ? 'text-sky-700' : 'text-gray-400')}>{l.diferenca > 0 ? '+' : ''}{num(l.diferenca)}</td>
                                        <td className="text-right">{l.situacao === 'fora_do_pedido' ? '—' : brl(l.precoPedido)}</td>
                                        <td className={cn('text-right', l.precoDiverge && 'font-bold text-amber-700')}>{l.precoNota == null ? '—' : brl(l.precoNota)}</td>
                                        <td><Badge variant={SITUACAO[l.situacao].cor}>{SITUACAO[l.situacao].texto}</Badge></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
            {po.status !== 'Recebido' && (
                <div className="rounded-xl border border-primary-200 bg-primary-50 p-3">
                    <p className="mb-2 text-sm font-semibold text-primary-900">
                        {d.candidatas.length ? 'Notas deste fornecedor que podem ser ligadas a este pedido:'
                            : d.notas.length ? 'Não há outras notas deste fornecedor para ligar. Quando o restante chegar, lance a nota em Entradas e volte aqui.'
                            : 'Nenhuma nota lançada deste fornecedor com produtos deste pedido. Lance a nota em Entradas e volte aqui.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {d.candidatas.map((n: any) => (
                            <Button key={n.id} size="sm" variant="outline" loading={busy} onClick={() => agir(() => api.reconcilePurchaseOrder(po.id, n.id), `NF ${n.invoiceNumber} conciliada`)}>
                                NF {n.invoiceNumber} · {dia(n.issueDate)} · {n.casam}/{po.items.length} itens{n.totalValue ? ` · ${brl(n.totalValue)}` : ''}
                            </Button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

const PedidoModal: React.FC<{ po: any; onClose: () => void; onChanged: () => void }> = ({ po, onClose, onChanged }) => {
    const confirmar = useConfirm();
    const editavel = ['Rascunho', 'Enviado'].includes(po.status) && !(po.entryIds || []).length;
    const [itens, setItens] = useState<any[]>(po.items.map((i: any) => ({ productId: i.productId?.id || i.productId, nome: i.productId?.name, unidade: i.productId?.unit, quantity: i.quantity, price: i.price, receivedQuantity: i.receivedQuantity })));
    const [obs, setObs] = useState(po.notes || '');
    const [previsao, setPrevisao] = useState(po.expectedDate ? String(po.expectedDate).slice(0, 10) : '');
    const [busy, setBusy] = useState(false);
    const total = itens.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.price) || 0), 0);
    const f = po.supplierId || {};

    const rodar = async (fn: () => Promise<any>, ok: string, fechar = false) => {
        setBusy(true);
        try { await fn(); toast.success(ok); onChanged(); if (fechar) onClose(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };
    const salvar = () => {
        if (!itens.length) { toast.error('O pedido precisa de ao menos um item.'); return Promise.resolve(); }
        return api.updatePurchaseOrder(po.id, { supplierId: f.id, items: itens.map((i) => ({ productId: i.productId, quantity: Number(i.quantity), price: Number(i.price) || 0 })), notes: obs, expectedDate: previsao || null });
    };

    return (
        <Modal isOpen onClose={onClose} size="xl" title={<span className="flex flex-wrap items-center gap-2">{po.number} <Badge variant={COR[po.status]}>{po.status}</Badge></span>}
            subtitle={`${f.tradeName || f.name || ''} · criado em ${dateBR(po.createdAt)}${po.sentAt ? ` · enviado em ${dateBR(po.sentAt)}` : ''}`}
            footer={<div className="flex flex-wrap justify-between gap-2">
                <div className="flex gap-2">
                    <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => imprimirPedidoDeCompra({ ...po, items: po.items.map((i: any, k: number) => ({ ...i, quantity: itens[k]?.quantity ?? i.quantity, price: itens[k]?.price ?? i.price })), total, notes: obs })}>Imprimir / PDF</Button>
                    {['Rascunho', 'Cancelado'].includes(po.status) && <Button variant="outline" disabled={busy} onClick={async () => { if (await confirmar({ title: 'Excluir pedido', message: `Excluir o pedido ${po.number}?`, danger: true } as any)) rodar(() => api.deletePurchaseOrder(po.id), 'Pedido excluído', true); }}>Excluir</Button>}
                    {['Rascunho', 'Enviado', 'Parcial'].includes(po.status) && <Button variant="outline" disabled={busy} onClick={async () => { if (await confirmar({ title: 'Cancelar pedido', message: `Cancelar o pedido ${po.number}?` })) rodar(() => api.setPurchaseOrderStatus(po.id, 'Cancelado'), 'Pedido cancelado', true); }}>Cancelar pedido</Button>}
                    {po.status === 'Cancelado' && <Button variant="outline" disabled={busy} onClick={() => rodar(() => api.setPurchaseOrderStatus(po.id, 'Rascunho'), 'Pedido reaberto como rascunho', true)}>Reabrir</Button>}
                </div>
                <div className="flex gap-2">
                    {editavel && <Button variant="outline" loading={busy} onClick={() => rodar(salvar, 'Pedido salvo')}>Salvar</Button>}
                    {po.status === 'Rascunho' && <Button loading={busy} onClick={() => rodar(async () => { await salvar(); await api.setPurchaseOrderStatus(po.id, 'Enviado'); }, 'Pedido marcado como enviado', true)}>Marcar como enviado</Button>}
                </div>
            </div>}>
            <div className="space-y-5">
                <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="table-base">
                        <thead><tr><th>Produto</th><th className="!text-right w-32">Quantidade</th><th className="!text-right w-36">Preço combinado</th><th className="!text-right">Valor</th>{editavel && <th className="w-10"></th>}</tr></thead>
                        <tbody>
                            {itens.map((i, k) => (
                                <tr key={i.productId}>
                                    <td className="font-medium text-gray-900 break-words">{i.nome || 'Produto removido'} <span className="text-xs text-gray-500">{i.unidade}</span></td>
                                    <td className="text-right">{editavel ? <input type="number" min="0.001" step="any" aria-label={`Quantidade de ${i.nome}`} className="field !w-24 !py-1 text-right font-bold" value={i.quantity} onChange={(e) => setItens(itens.map((x, j) => j === k ? { ...x, quantity: e.target.value } : x))} /> : num(i.quantity)}</td>
                                    <td className="text-right">{editavel ? <input type="number" min="0" step="0.01" aria-label={`Preço de ${i.nome}`} className="field !w-28 !py-1 text-right" value={i.price} onChange={(e) => setItens(itens.map((x, j) => j === k ? { ...x, price: e.target.value } : x))} /> : brl(i.price)}</td>
                                    <td className="text-right whitespace-nowrap">{brl((Number(i.quantity) || 0) * (Number(i.price) || 0))}</td>
                                    {editavel && <td><button type="button" aria-label={`Remover ${i.nome}`} className="rounded p-1 text-rose-600 hover:bg-rose-50" onClick={() => setItens(itens.filter((_, j) => j !== k))}>✕</button></td>}
                                </tr>
                            ))}
                        </tbody>
                        <tfoot><tr><td colSpan={3} className="text-right font-bold">Total</td><td className="text-right font-black">{brl(total)}</td>{editavel && <td></td>}</tr></tfoot>
                    </table>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                    <Input label="Entrega prevista" type="date" value={previsao} onChange={(e) => setPrevisao(e.target.value)} disabled={!editavel} />
                    <div className="sm:col-span-2"><Input label="Observações para o fornecedor" value={obs} onChange={(e) => setObs(e.target.value)} disabled={!editavel} /></div>
                </div>
                {!['Rascunho', 'Cancelado'].includes(po.status) && <Conciliacao po={po} onChanged={onChanged} />}
            </div>
        </Modal>
    );
};

const PurchaseOrders: React.FC = () => {
    const [lista, setLista] = useState<any[] | null>(null);
    const [aba, setAba] = useState<Aba>('abertos');
    const [busca, setBusca] = useState('');
    const [aberto, setAberto] = useState<string | null>(null);
    const q = useDebounced(normalize(busca), 200);

    const carregar = useCallback(() => api.listPurchaseOrders().then(setLista).catch((e) => toast.error(e.message)), []);
    useEffect(() => { carregar(); }, [carregar]);

    const cont = useMemo(() => {
        const l = lista || [];
        return { abertos: l.filter((p) => ['Enviado', 'Parcial'].includes(p.status)).length, Rascunho: l.filter((p) => p.status === 'Rascunho').length, Recebido: l.filter((p) => p.status === 'Recebido').length, Cancelado: l.filter((p) => p.status === 'Cancelado').length, todos: l.length };
    }, [lista]);
    const filtrada = useMemo(() => (lista || []).filter((p) => {
        if (aba === 'abertos' ? !['Enviado', 'Parcial'].includes(p.status) : aba !== 'todos' && p.status !== aba) return false;
        return !q || normalize(`${p.number} ${p.supplierId?.name || ''} ${p.supplierId?.tradeName || ''} ${p.items.map((i: any) => i.productId?.name).join(' ')}`).includes(q);
    }), [lista, aba, q]);
    const pg = usePagination(filtrada, 10, `${aba}|${q}`);
    const atual = lista?.find((p) => p.id === aberto) || null;

    if (!lista) return <Spinner label="Carregando pedidos de compra..." />;
    return (
        <div>
            <PageHeader title="Pedidos de compra" icon={<IconCart />} subtitle="Pedidos por fornecedor, gerados na lista de compras, e a conferência com a nota fiscal que chega." />
            <Card className="mb-5 p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <Segmented value={aba} onChange={setAba} className="overflow-x-auto" options={[
                        { value: 'abertos', label: <>Em aberto <span className="ml-1 text-xs opacity-70">{cont.abertos}</span></> },
                        { value: 'Rascunho', label: <>Rascunhos <span className="ml-1 text-xs opacity-70">{cont.Rascunho}</span></> },
                        { value: 'Recebido', label: <>Recebidos <span className="ml-1 text-xs opacity-70">{cont.Recebido}</span></> },
                        { value: 'Cancelado', label: <>Cancelados <span className="ml-1 text-xs opacity-70">{cont.Cancelado}</span></> },
                        { value: 'todos', label: <>Todos <span className="ml-1 text-xs opacity-70">{cont.todos}</span></> },
                    ]} />
                    <Input containerClassName="flex-1" icon={<IconSearch />} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por número, fornecedor ou produto..." />
                </div>
            </Card>
            {!pg.pageItems.length ? (
                <Card><EmptyState title={cont.todos ? 'Nenhum pedido neste filtro' : 'Nenhum pedido de compra ainda'}
                    description={cont.todos ? 'Troque a aba ou a busca.' : 'Em Relatórios › Lista de compras, marque os itens e use "Gerar pedidos de compra": sai um rascunho por fornecedor.'} /></Card>
            ) : (
                <div className="space-y-3">
                    {pg.pageItems.map((p: any) => (
                        <Card key={p.id} className="p-4">
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="min-w-0 flex-1">
                                    <p className="flex flex-wrap items-center gap-2 text-lg font-black text-gray-900">{p.number} <Badge variant={COR[p.status]}>{p.status}</Badge></p>
                                    <p className="text-sm text-gray-700">{p.supplierId?.tradeName || p.supplierId?.name}</p>
                                    <p className="text-xs text-gray-500">
                                        {p.items.length} item(ns) · {brl(p.total)} · criado em {dateBR(p.createdAt)}
                                        {p.expectedDate && ` · previsto ${dia(p.expectedDate)}`}
                                        {['Enviado', 'Parcial', 'Recebido'].includes(p.status) && ` · ${p.itensRecebidos}/${p.items.length} item(ns) recebidos`}
                                    </p>
                                </div>
                                <Button variant="outline" onClick={() => setAberto(p.id)}>{['Enviado', 'Parcial'].includes(p.status) ? 'Abrir / conciliar' : 'Abrir'}</Button>
                                <Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => imprimirPedidoDeCompra(p)}>PDF</Button>
                            </div>
                            <p className="mt-2 line-clamp-1 text-xs text-gray-500">{p.items.map((i: any) => i.productId?.name).join(' · ')}</p>
                        </Card>
                    ))}
                    <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                </div>
            )}
            {atual && <PedidoModal key={atual.id + atual.status + (atual.entryIds || []).length} po={atual} onClose={() => setAberto(null)} onChanged={carregar} />}
        </div>
    );
};

export default PurchaseOrders;
