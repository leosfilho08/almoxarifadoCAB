import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader, EmptyState, Segmented, Spinner, useDebounced } from '../components/ui/Common';
import { IconAlert, IconCart } from '../components/ui/Icons';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import type { SimilarEmEstoque } from '../lib/api';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { dateBR } from '../lib/format';
import { emojiDoProduto } from '../lib/emojiProduto';
import { cn } from '../components/ui/cn';

const COR: Record<string, any> = { Pendente: 'warning', Aprovada: 'info', Comprada: 'success', Recusada: 'danger', Cancelada: 'secondary' };
const URGENCIAS = ['Baixa', 'Normal', 'Urgente'] as const;
type Decisao = null | { tipo: 'mesmo'; item: SimilarEmEstoque } | { tipo: 'diferente' };

const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString('pt-BR');

/** Cartão de um item que já existe no estoque: foto, nome, descrição e saldo — para a pessoa reconhecer. */
export const ItemExistenteCard: React.FC<{ item: SimilarEmEstoque; onEste?: () => void }> = ({ item, onEste }) => {
    const saldo = item.quantity;
    return (
        <li className="flex gap-3 rounded-xl border border-amber-200 bg-white p-3" data-testid="item-existente">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-4xl">
                {item.photoUrl || item.thumbUrl
                    ? <img src={item.photoUrl || item.thumbUrl} alt={`Foto de ${item.name}`} loading="lazy" className="h-full w-full object-contain" />
                    : <span aria-hidden="true">{emojiDoProduto(item.name, item.category)}</span>}
            </div>
            <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900 break-words">{item.name}</p>
                {item.description
                    ? <p className="text-xs text-gray-600 break-words">{item.description}</p>
                    : <p className="text-xs italic text-gray-400">sem descrição cadastrada</p>}
                <p className="mt-1 text-xs text-gray-500">
                    {item.category || 'Sem categoria'}{item.barcode ? ` · EAN ${item.barcode}` : ''}
                </p>
                <p className="mt-0.5 text-xs">
                    <b className={saldo > 0 ? 'text-emerald-700' : 'text-rose-700'}>{saldo > 0 ? `Em estoque: ${num(saldo)} ${item.unit}` : 'Sem estoque agora'}</b>
                    {item.reserved > 0 && <span className="text-gray-500"> · {num(item.reserved)} reservado(s)</span>}
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">{Math.round(item.score * 100)}% parecido</span>
                </p>
                {onEste && <Button size="sm" variant="outline" className="mt-2" onClick={onEste}>É este item — pedir reposição</Button>}
            </div>
        </li>
    );
};

const Formulario: React.FC<{ onCriada: () => void }> = ({ onCriada }) => {
    const { sectors } = useData();
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [quantity, setQuantity] = useState('1');
    const [unit, setUnit] = useState('un');
    const [urgency, setUrgency] = useState<typeof URGENCIAS[number]>('Normal');
    const [justification, setJustification] = useState('');
    const [sectorId, setSectorId] = useState('');
    const [similares, setSimilares] = useState<SimilarEmEstoque[]>([]);
    const [verificando, setVerificando] = useState(false);
    const [decisao, setDecisao] = useState<Decisao>(null);
    const [enviando, setEnviando] = useState(false);

    const nomeDebounced = useDebounced(name.trim(), 400);
    const descDebounced = useDebounced(description.trim(), 600);
    // Cada vez que o nome muda, a conferência recomeça e a decisão anterior perde a validade
    useEffect(() => { setDecisao(null); }, [nomeDebounced]);
    useEffect(() => {
        if (nomeDebounced.length < 3) { setSimilares([]); return; }
        let vivo = true; setVerificando(true);
        api.checkPurchaseRequest(nomeDebounced, descDebounced)
            .then((r) => { if (vivo) setSimilares(r.similares); })
            .catch(() => { if (vivo) setSimilares([]); })
            .finally(() => { if (vivo) setVerificando(false); });
        return () => { vivo = false; };
    }, [nomeDebounced, descDebounced]);

    const aguardandoDecisao = similares.length > 0 && !decisao && name.trim() === nomeDebounced;
    const escolherEste = (item: SimilarEmEstoque) => { setDecisao({ tipo: 'mesmo', item }); setName(item.name); setUnit(item.unit || unit); };

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (aguardandoDecisao) { toast.error('Confira os itens que já existem no estoque e diga se é um deles.'); return; }
        setEnviando(true);
        try {
            await api.createPurchaseRequest({
                name: name.trim(), description: description.trim(), quantity: Number(String(quantity).replace(',', '.')), unit: unit.trim() || 'un',
                urgency, justification: justification.trim(), sectorId: sectorId || null,
                productId: decisao?.tipo === 'mesmo' ? decisao.item.id : null,
                confirmarDiferente: decisao?.tipo === 'diferente',
            });
            toast.success('Solicitação enviada.');
            setName(''); setDescription(''); setQuantity('1'); setJustification(''); setDecisao(null); setSimilares([]);
            onCriada();
        } catch (err: any) {
            toast.error(err.message);
            if (err.data?.code === 'ITEM_EXISTENTE') setSimilares(err.data.similares || []);   // o estoque mudou entre a conferência e o envio
        } finally { setEnviando(false); }
    };

    return (
        <Card>
            <CardHeader title="Nova solicitação de compra" subtitle="Peça o que o almoxarifado não tem. Antes de enviar, conferimos se já existe algo parecido no estoque." />
            <form onSubmit={enviar} className="grid grid-cols-1 gap-4 p-5 md:grid-cols-6">
                <Input containerClassName="md:col-span-4" label="O que precisa ser comprado? *" value={name} onChange={(e) => setName(e.target.value)} required minLength={3}
                    placeholder="Ex.: Caneta esferográfica azul ponta fina" data-testid="sc-nome" autoFocus />
                <Input containerClassName="md:col-span-1" label="Quantidade *" type="number" min="0.001" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
                <Input containerClassName="md:col-span-1" label="Unidade" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="un, cx, pct" />

                {/* Conferência com o estoque */}
                {(verificando && nomeDebounced.length >= 3) && <p className="text-xs text-gray-500 md:col-span-6">Conferindo o estoque...</p>}
                {similares.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 md:col-span-6" data-testid="aviso-estoque" role="alert">
                        <p className="flex items-center gap-2 text-sm font-bold text-amber-900"><IconAlert className="h-4 w-4" />
                            {similares.length === 1 ? 'Já existe no estoque um item parecido' : `Já existem ${similares.length} itens parecidos no estoque`}
                        </p>
                        <p className="mb-2 text-xs text-amber-800">Veja se é o que você precisa. Pode ser parecido e mesmo assim ser outro item (cor, tamanho, marca).</p>
                        <ul className="space-y-2">
                            {similares.map((s) => <ItemExistenteCard key={s.id} item={s} onEste={decisao ? undefined : () => escolherEste(s)} />)}
                        </ul>
                        {!decisao && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <Button variant="primary" onClick={() => setDecisao({ tipo: 'diferente' })} data-testid="sc-diferente">Nenhum deles — é um item diferente</Button>
                                <span className="text-xs text-amber-800">ou escolha "É este item" acima para pedir reposição dele.</span>
                            </div>
                        )}
                        {decisao?.tipo === 'diferente' && (
                            <p className="mt-3 text-xs font-semibold text-emerald-800" data-testid="sc-decisao">✓ Você confirmou que é um item diferente. <button type="button" className="underline" onClick={() => setDecisao(null)}>desfazer</button></p>
                        )}
                        {decisao?.tipo === 'mesmo' && (
                            <p className="mt-3 text-xs font-semibold text-emerald-800" data-testid="sc-decisao">✓ Reposição de “{decisao.item.name}”. <button type="button" className="underline" onClick={() => setDecisao(null)}>trocar</button></p>
                        )}
                    </div>
                )}

                <div className="md:col-span-6">
                    <Textarea label="Descrição (marca, tamanho, cor, modelo)" value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
                        placeholder="Quanto mais detalhe, mais fácil de acertar na compra" />
                </div>
                <div className="md:col-span-3">
                    <label className="field-label" htmlFor="sc-setor">Setor</label>
                    <select id="sc-setor" className="field" value={sectorId} onChange={(e) => setSectorId(e.target.value)}>
                        <option value="">— não informar —</option>
                        {sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
                <div className="md:col-span-3">
                    <span className="field-label">Urgência</span>
                    <Segmented value={urgency} onChange={setUrgency} options={URGENCIAS.map((u) => ({ value: u, label: u }))} />
                </div>
                <Input containerClassName="md:col-span-6" label="Para que será usado?" value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Ex.: Prova do 9º ano na sexta" />
                <div className="flex items-center justify-end gap-3 md:col-span-6">
                    {aguardandoDecisao && <span className="text-xs font-semibold text-amber-800">Responda a conferência acima para enviar.</span>}
                    <Button type="submit" loading={enviando} disabled={aguardandoDecisao || verificando} icon={<IconCart className="h-4 w-4" />} data-testid="sc-enviar">Enviar solicitação</Button>
                </div>
            </form>
        </Card>
    );
};

const PurchaseRequests: React.FC = () => {
    const { user } = useAuth();
    const gestor = hasPermission(user as any, PERMISSIONS.ENTRY_WRITE) || hasPermission(user as any, PERMISSIONS.ORDER_APPROVE);
    const [lista, setLista] = useState<any[] | null>(null);
    const [aba, setAba] = useState<'abertas' | 'todas'>('abertas');
    const [recusando, setRecusando] = useState<any>(null);
    const [motivo, setMotivo] = useState('');
    const [ocupado, setOcupado] = useState('');

    const carregar = useCallback(() => api.listPurchaseRequests().then(setLista).catch((e) => { toast.error(e.message); setLista([]); }), []);
    useEffect(() => { carregar(); }, [carregar]);

    const mudar = async (r: any, status: string, nota = '') => {
        setOcupado(r.id);
        try { await api.setPurchaseRequestStatus(r.id, status, nota); toast.success(`${r.number}: ${status.toLowerCase()}.`); await carregar(); }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(''); }
    };
    const visiveis = useMemo(() => (lista || []).filter((r) => aba === 'todas' || r.status === 'Pendente' || r.status === 'Aprovada'), [lista, aba]);

    return (
        <div className="space-y-5">
            <PageHeader title="Solicitações de compra" subtitle={gestor ? 'Pedidos de compra feitos pelos setores' : 'Peça itens que o almoxarifado precisa comprar e acompanhe as suas solicitações'} />
            <Formulario onCriada={carregar} />
            <Card>
                <CardHeader title={gestor ? 'Solicitações' : 'Minhas solicitações'} actions={<Segmented value={aba} onChange={setAba} options={[{ value: 'abertas', label: 'Em aberto' }, { value: 'todas', label: 'Todas' }]} />} />
                {!lista ? <Spinner label="Carregando..." /> : !visiveis.length ? (
                    <EmptyState title="Nenhuma solicitação" description={aba === 'abertas' ? 'Nada em aberto no momento.' : 'Ainda não há solicitações.'} />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="table-base" data-testid="sc-tabela">
                            <thead><tr><th>Item</th><th className="!text-right">Qtd.</th><th>Quem pediu</th><th>Situação</th>{gestor && <th className="!text-right">Ações</th>}</tr></thead>
                            <tbody>
                                {visiveis.map((r) => {
                                    const p = r.productId;
                                    return (
                                        <tr key={r.id}>
                                            <td>
                                                <p className="font-semibold text-gray-900 break-words">{r.name} {r.urgency === 'Urgente' && <Badge variant="danger">Urgente</Badge>}</p>
                                                <p className="text-xs text-gray-500">{r.number} · {dateBR(r.createdAt)}{p ? ` · reposição (estoque ${num(p.quantity || 0)} ${p.unit})` : ' · item novo'}</p>
                                                {r.description && <p className="text-xs text-gray-600 break-words">{r.description}</p>}
                                                {r.justification && <p className="text-xs italic text-gray-500">“{r.justification}”</p>}
                                            </td>
                                            <td className="text-right whitespace-nowrap">{num(r.quantity)} <span className="text-xs text-gray-500">{r.unit}</span></td>
                                            <td className="text-sm">{r.requestedBy?.name}{r.sectorId?.name && <span className="block text-xs text-gray-500">{r.sectorId.name}</span>}</td>
                                            <td>
                                                <Badge variant={COR[r.status]}>{r.status}</Badge>
                                                {r.status === 'Recusada' && r.decisionNote && <p className="mt-1 text-xs text-rose-700">{r.decisionNote}</p>}
                                            </td>
                                            {gestor && (
                                                <td className="text-right whitespace-nowrap">
                                                    <div className="flex flex-wrap justify-end gap-1.5">
                                                        {r.status === 'Pendente' && <Button size="sm" loading={ocupado === r.id} onClick={() => mudar(r, 'Aprovada')}>Aprovar</Button>}
                                                        {r.status === 'Aprovada' && <Button size="sm" variant="success" loading={ocupado === r.id} onClick={() => mudar(r, 'Comprada')}>Comprada</Button>}
                                                        {(r.status === 'Pendente' || r.status === 'Aprovada') && <Button size="sm" variant="outline" onClick={() => { setRecusando(r); setMotivo(''); }}>Recusar</Button>}
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
                {!gestor && (lista || []).some((r) => r.status === 'Pendente' && r.requestedBy?.id === (user as any)?.id) && (
                    <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
                        Pediu por engano? <button type="button" className="font-semibold text-primary-700 underline"
                            onClick={async () => { const r = (lista || []).find((x) => x.status === 'Pendente' && x.requestedBy?.id === (user as any)?.id); if (r) await mudar(r, 'Cancelada'); }}>Cancelar a solicitação pendente mais recente</button>
                    </div>
                )}
            </Card>

            <Modal isOpen={!!recusando} onClose={() => setRecusando(null)} title="Recusar solicitação" size="md"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRecusando(null)}>Voltar</Button>
                    <Button variant="danger" disabled={!motivo.trim()} onClick={async () => { const r = recusando; setRecusando(null); await mudar(r, 'Recusada', motivo.trim()); }}>Recusar</Button></div>}>
                <p className="mb-2 text-sm text-gray-600">{recusando?.name} — {recusando?.requestedBy?.name}</p>
                <Textarea label="Motivo (o solicitante vai ver)" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus />
            </Modal>
        </div>
    );
};

export default PurchaseRequests;
