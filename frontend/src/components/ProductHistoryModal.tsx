import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Segmented, Spinner } from './ui/Common';
import { IconChart } from './ui/Icons';
import { getProductLinkedOrders, PedidosDoProduto } from '../lib/api';
import type { Product, ProductEntry, Supplier } from '../types';

type Aba = 'entradas' | 'material' | 'compra' | 'solicitacoes';
type Variante = 'success' | 'warning' | 'danger' | 'info' | 'secondary' | 'primary';

const dia = (v: string | Date) => new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const brl4 = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const corMaterial: Record<string, Variante> = { Pendente: 'warning', Autorizado: 'info', Entregue: 'primary', Recebido: 'success', Negado: 'danger' };
const corCompra: Record<string, Variante> = { Rascunho: 'secondary', Enviado: 'info', Parcial: 'warning', Recebido: 'success', Cancelado: 'danger' };
const corSolicitacao: Record<string, Variante> = { Pendente: 'warning', Aprovada: 'info', Comprada: 'success', Recusada: 'danger', Cancelada: 'secondary' };

const Tabela: React.FC<{ cabecalho: { t: string; direita?: boolean }[]; children: React.ReactNode }> = ({ cabecalho, children }) => (
    <div className="max-h-[45vh] overflow-auto rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50">
                <tr>{cabecalho.map((c) => <th key={c.t} className={`px-3 py-2 text-xs font-medium text-gray-500 ${c.direita ? 'text-right' : 'text-left'}`}>{c.t}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">{children}</tbody>
        </table>
    </div>
);
const Vazio: React.FC<{ texto: string }> = ({ texto }) => <div className="rounded-lg border border-dashed border-gray-300 py-10 text-center text-sm text-gray-500">{texto}</div>;

/**
 * Histórico do produto: compras (entradas) e, ao lado, os pedidos ligados a ele —
 * pedidos de material dos setores, pedidos de compra a fornecedores e solicitações de compra.
 */
export const ProductHistoryModal: React.FC<{
    product: Product | undefined; isOpen: boolean; onClose: () => void;
    productEntries: ProductEntry[]; suppliers: Supplier[]; onViewKardex?: (productId: string) => void;
}> = ({ product, isOpen, onClose, productEntries, suppliers, onViewKardex }) => {
    const [aba, setAba] = useState<Aba>('entradas');
    const [pedidos, setPedidos] = useState<PedidosDoProduto | null>(null);
    const [carregando, setCarregando] = useState(false);
    const [erro, setErro] = useState('');

    useEffect(() => {
        if (!isOpen || !product) return;
        setAba('entradas'); setPedidos(null); setErro(''); setCarregando(true);
        let vivo = true;
        getProductLinkedOrders(product.id).then((r) => vivo && setPedidos(r)).catch((e) => vivo && setErro(e?.message || 'Não foi possível carregar os pedidos.')).finally(() => vivo && setCarregando(false));
        return () => { vivo = false; };
    }, [isOpen, product?.id]);

    const entradas = useMemo(() => {
        if (!product || !productEntries) return [];
        return productEntries
            .filter((entry) => entry.items && entry.items.some((item) => item.productId?.id === product.id))
            .map((entry) => {
                const item = entry.items.find((i) => i.productId?.id === product.id);
                const supplierIdValue = typeof entry.supplierId === 'object' ? entry.supplierId?.id : entry.supplierId;
                return { id: entry.id, date: new Date(entry.issueDate), invoiceNumber: entry.invoiceNumber, supplierName: suppliers.find((s) => s.id === supplierIdValue)?.name || 'Desconhecido', quantity: item?.quantity || 0, price: item?.price || 0 };
            })
            .sort((a, b) => b.date.getTime() - a.date.getTime());
    }, [product, productEntries, suppliers]);

    if (!product) return null;

    const abas: { value: Aba; label: string }[] = [{ value: 'entradas', label: `Entradas (${entradas.length})` }];
    if (pedidos?.material) abas.push({ value: 'material', label: `Pedidos de material (${pedidos.material.total})` });
    if (pedidos?.compra) abas.push({ value: 'compra', label: `Pedidos de compra (${pedidos.compra.total})` });
    if (pedidos?.solicitacoes) abas.push({ value: 'solicitacoes', label: `Solicitações (${pedidos.solicitacoes.total})` });
    const cortou = (b: { total: number; itens: unknown[] } | null | undefined) => !!b && b.total > b.itens.length;
    const un = product.unit || '';
    const qtdMaterial = (m: { quantidade: number; quantidadeFracionada: number }) => [m.quantidade ? `${m.quantidade} ${un}` : '', m.quantidadeFracionada ? `${m.quantidadeFracionada} ${product.fractionUnit || 'fração'}` : ''].filter(Boolean).join(' + ') || '—';
    const qtdDevolvida = (m: { devolvida: number; devolvidaFracionada: number }) => [m.devolvida ? `${m.devolvida} ${un}` : '', m.devolvidaFracionada ? `${m.devolvidaFracionada} ${product.fractionUnit || 'fração'}` : ''].filter(Boolean).join(' + ');

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Histórico: ${product.name}`} size="lg"
            subtitle="Compras (entradas) e os pedidos ligados a este produto. Para ver também saídas, devoluções e o saldo ao longo do tempo, abra o Kardex completo."
            footer={<div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={onClose}>Fechar</Button>
                {onViewKardex && <Button icon={<IconChart className="h-4 w-4" />} onClick={() => { onViewKardex(product.id); onClose(); }}>Ver Kardex completo</Button>}
            </div>}>
            <div className="space-y-4">
                <Segmented value={aba} onChange={setAba} options={abas} className="w-full sm:w-auto" />
                {carregando && aba !== 'entradas' && <Spinner label="Carregando pedidos…" />}
                {erro && <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{erro} As entradas continuam disponíveis.</p>}

                {aba === 'entradas' && (entradas.length ? (
                    <Tabela cabecalho={[{ t: 'Data' }, { t: 'Nº Nota' }, { t: 'Fornecedor' }, { t: 'Qtd.', direita: true }, { t: 'Preço unit.', direita: true }]}>
                        {entradas.map((r) => (
                            <tr key={r.id}>
                                <td className="whitespace-nowrap px-3 py-2 text-gray-600">{dia(r.date)}</td>
                                <td className="whitespace-nowrap px-3 py-2 font-semibold text-primary-700">#{r.invoiceNumber}</td>
                                <td className="max-w-[180px] truncate px-3 py-2 text-gray-600" title={r.supplierName}>{r.supplierName}</td>
                                <td className="px-3 py-2 text-right font-semibold text-gray-900">{r.quantity}</td>
                                <td className="px-3 py-2 text-right font-semibold text-gray-900">{brl4(r.price)}</td>
                            </tr>
                        ))}
                    </Tabela>
                ) : <Vazio texto="Nenhuma entrada registrada para este produto." />)}

                {aba === 'material' && pedidos?.material && (pedidos.material.itens.length ? (
                    <>
                        <Tabela cabecalho={[{ t: 'Data' }, { t: 'Protocolo' }, { t: 'Setor' }, { t: 'Solicitante' }, { t: 'Qtd.', direita: true }, { t: 'Situação' }]}>
                            {pedidos.material.itens.map((m) => (
                                <tr key={m.id} data-testid="linha-pedido-material">
                                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{dia(m.data)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-semibold text-primary-700">#{m.protocolo}</td>
                                    <td className="px-3 py-2 text-gray-900">{m.setor || '—'}</td>
                                    <td className="max-w-[160px] truncate px-3 py-2 text-gray-600" title={m.solicitante}>{m.solicitante || '—'}{m.origem === 'QR do setor' && <span className="ml-1 text-[11px] text-gray-400">(QR)</span>}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">{qtdMaterial(m)}{qtdDevolvida(m) && <span className="block text-[11px] font-normal text-gray-500">devolvido: {qtdDevolvida(m)}</span>}</td>
                                    <td className="px-3 py-2"><Badge variant={corMaterial[m.situacao] || 'secondary'}>{m.situacao}</Badge></td>
                                </tr>
                            ))}
                        </Tabela>
                        {cortou(pedidos.material) && <p className="text-xs text-gray-500">Mostrando os {pedidos.material.itens.length} mais recentes de {pedidos.material.total}.</p>}
                    </>
                ) : <Vazio texto="Nenhum setor pediu este produto ainda." />)}

                {aba === 'compra' && pedidos?.compra && (pedidos.compra.itens.length ? (
                    <>
                        <Tabela cabecalho={[{ t: 'Data' }, { t: 'Pedido' }, { t: 'Fornecedor' }, { t: 'Qtd.', direita: true }, { t: 'Chegou', direita: true }, { t: 'Preço unit.', direita: true }, { t: 'Situação' }]}>
                            {pedidos.compra.itens.map((c) => (
                                <tr key={c.id} data-testid="linha-pedido-compra">
                                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{dia(c.data)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-primary-700">{c.numero}</td>
                                    <td className="max-w-[180px] truncate px-3 py-2 text-gray-600" title={c.fornecedor}>{c.fornecedor || '—'}</td>
                                    <td className="px-3 py-2 text-right font-semibold text-gray-900">{c.quantidade}</td>
                                    <td className="px-3 py-2 text-right text-gray-600">{c.recebido}</td>
                                    <td className="px-3 py-2 text-right text-gray-900">{brl4(c.preco)}</td>
                                    <td className="px-3 py-2"><Badge variant={corCompra[c.situacao] || 'secondary'}>{c.situacao}</Badge></td>
                                </tr>
                            ))}
                        </Tabela>
                        {cortou(pedidos.compra) && <p className="text-xs text-gray-500">Mostrando os {pedidos.compra.itens.length} mais recentes de {pedidos.compra.total}.</p>}
                    </>
                ) : <Vazio texto="Este produto não está em nenhum pedido de compra." />)}

                {aba === 'solicitacoes' && pedidos?.solicitacoes && (pedidos.solicitacoes.itens.length ? (
                    <>
                        <Tabela cabecalho={[{ t: 'Data' }, { t: 'Solicitação' }, { t: 'Setor' }, { t: 'Quem pediu' }, { t: 'Qtd.', direita: true }, { t: 'Situação' }]}>
                            {pedidos.solicitacoes.itens.map((s) => (
                                <tr key={s.id} data-testid="linha-solicitacao">
                                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">{dia(s.data)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-primary-700">{s.numero}{s.urgencia === 'Urgente' && <Badge variant="danger" className="ml-1.5">Urgente</Badge>}</td>
                                    <td className="px-3 py-2 text-gray-900">{s.setor || '—'}</td>
                                    <td className="max-w-[160px] truncate px-3 py-2 text-gray-600" title={s.solicitante}>{s.solicitante || '—'}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">{s.quantidade} {s.unidade}</td>
                                    <td className="px-3 py-2"><Badge variant={corSolicitacao[s.situacao] || 'secondary'}>{s.situacao}</Badge></td>
                                </tr>
                            ))}
                        </Tabela>
                        {cortou(pedidos.solicitacoes) && <p className="text-xs text-gray-500">Mostrando as {pedidos.solicitacoes.itens.length} mais recentes de {pedidos.solicitacoes.total}.</p>}
                    </>
                ) : <Vazio texto="Nenhuma solicitação de compra para este produto." />)}
            </div>
        </Modal>
    );
};
