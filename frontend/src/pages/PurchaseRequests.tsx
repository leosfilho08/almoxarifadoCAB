import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader, EmptyState, Segmented, Spinner, StatCard, useDebounced } from '../components/ui/Common';
import { IconAlert, IconCart, IconSearch, IconTruck, IconClock, IconCheck } from '../components/ui/Icons';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import type { SimilarEmEstoque } from '../lib/api';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { dateBR, dateTimeBR } from '../lib/format';
import { CATEGORIAS_COMPRA, STATUS_COMPRA, diasParaChegar, textoPrazo, filtrarSolicitacoes, contarEtapas, FILTROS_VAZIOS, type FiltrosCompra } from '../lib/compras';
import { emojiDoProduto } from '../lib/emojiProduto';
import { cn } from '../components/ui/cn';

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

const Formulario: React.FC<{ onCriada: (r: any) => void; onCancelar: () => void }> = ({ onCriada, onCancelar }) => {
    const { sectors } = useData();
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [quantity, setQuantity] = useState('1');
    const [unit, setUnit] = useState('un');
    const [urgency, setUrgency] = useState<typeof URGENCIAS[number]>('Normal');
    const [category, setCategory] = useState<typeof CATEGORIAS_COMPRA[number]>('Uso/Consumo');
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
            const criada = await api.createPurchaseRequest({
                name: name.trim(), description: description.trim(), quantity: Number(String(quantity).replace(',', '.')), unit: unit.trim() || 'un',
                urgency, category, justification: justification.trim(), sectorId: sectorId || null,
                productId: decisao?.tipo === 'mesmo' ? decisao.item.id : null,
                confirmarDiferente: decisao?.tipo === 'diferente',
            });
            toast.success(`Solicitação ${criada.number} enviada.`);
            onCriada(criada);
        } catch (err: any) {
            toast.error(err.message);
            if (err.data?.code === 'ITEM_EXISTENTE') setSimilares(err.data.similares || []);   // o estoque mudou entre a conferência e o envio
        } finally { setEnviando(false); }
    };

    return (
        <form onSubmit={enviar} className="grid grid-cols-1 gap-4 md:grid-cols-6">
            <p className="text-sm text-gray-500 md:col-span-6">Peça o que o almoxarifado não tem. Antes de enviar, conferimos se já existe algo parecido no estoque.</p>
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
                <div className="md:col-span-6">
                    <span className="field-label">Tipo de compra</span>
                    <Segmented value={category} onChange={setCategory} options={CATEGORIAS_COMPRA.map((c) => ({ value: c, label: c }))} />
                </div>
                <Input containerClassName="md:col-span-6" label="Para que será usado?" value={justification} onChange={(e) => setJustification(e.target.value)} placeholder="Ex.: Prova do 9º ano na sexta" />
                <div className="flex items-center justify-end gap-3 md:col-span-6">
                    <Button type="button" variant="secondary" onClick={onCancelar}>Fechar</Button>
                    {aguardandoDecisao && <span className="text-xs font-semibold text-amber-800">Responda a conferência acima para enviar.</span>}
                    <Button type="submit" loading={enviando} disabled={aguardandoDecisao || verificando} icon={<IconCart className="h-4 w-4" />} data-testid="sc-enviar">Enviar solicitação</Button>
                </div>
        </form>
    );
};

const UTC = { timeZone: 'UTC' } as const;
const dataPrevisao = (d?: string | null) => dateBR(d, UTC);
const ETAPAS: { status: string; rotulo: string }[] = [
    { status: 'Pendente', rotulo: 'Pedido' }, { status: 'Aprovada', rotulo: 'Autorizado' }, { status: 'Comprada', rotulo: 'Comprado' },
    { status: 'Chegou', rotulo: 'Chegou' }, { status: 'Retirada', rotulo: 'Retirado' },
];

const BadgeStatus: React.FC<{ status: string }> = ({ status }) => {
    const s = STATUS_COMPRA[status as keyof typeof STATUS_COMPRA];
    return <Badge variant={(s?.cor || 'secondary') as any}>{s?.rotulo || status}</Badge>;
};

/** Linha do prazo: "Online · chega em 4 dias (22/12)" ou "atrasada 2 dias". */
const Prazo: React.FC<{ r: any; className?: string }> = ({ r, className }) => {
    if (r.status !== 'Comprada') return null;
    const dias = diasParaChegar(r.expectedArrival);
    const atrasada = dias != null && dias < 0;
    return (
        <p className={cn('text-xs font-semibold', atrasada ? 'text-rose-700' : 'text-sky-700', className)} data-testid="sc-prazo">
            {r.purchaseMode === 'online' ? '🛒 Online' : '🏬 Física'}
            {r.expectedArrival && <> · {textoPrazo(dias)} ({dataPrevisao(r.expectedArrival)})</>}
            {r.store && <span className="font-normal text-gray-500"> · {r.store}</span>}
        </p>
    );
};

/** Andamento em etapas: o que já foi feito, onde está e o que falta. */
const Andamento: React.FC<{ r: any }> = ({ r }) => {
    const encerrada = r.status === 'Recusada' || r.status === 'Cancelada';
    const atual = ETAPAS.findIndex((e) => e.status === r.status);
    if (encerrada) return <p className={cn('rounded-lg px-3 py-2 text-sm font-semibold', r.status === 'Recusada' ? 'bg-rose-50 text-rose-800' : 'bg-gray-100 text-gray-700')}>{STATUS_COMPRA[r.status as keyof typeof STATUS_COMPRA].rotulo}{r.decisionNote ? ` — ${r.decisionNote}` : ''}</p>;
    return (
        <ol className="flex items-start" aria-label="Andamento da solicitação" data-testid="sc-andamento">
            {ETAPAS.map((e, i) => {
                const feito = i < atual;   // compra física que já estava em mãos pula "Comprado": conta como feito
                const aqui = i === atual;
                return (
                    <li key={e.status} className="flex min-w-0 flex-1 flex-col items-center text-center">
                        <div className="flex w-full items-center">
                            <span className={cn('h-0.5 flex-1', i === 0 ? 'opacity-0' : feito || aqui ? 'bg-primary-500' : 'bg-gray-200')} />
                            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold',
                                aqui ? 'border-primary-600 bg-primary-600 text-white' : feito ? 'border-primary-500 bg-primary-100 text-primary-700' : 'border-gray-300 bg-white text-gray-400')}>
                                {feito && !aqui ? <IconCheck className="h-3.5 w-3.5" /> : i + 1}
                            </span>
                            <span className={cn('h-0.5 flex-1', i === ETAPAS.length - 1 ? 'opacity-0' : i < atual ? 'bg-primary-500' : 'bg-gray-200')} />
                        </div>
                        <span className={cn('mt-1 text-[11px] leading-tight', aqui ? 'font-bold text-primary-700' : 'text-gray-500')}>{e.rotulo}</span>
                    </li>
                );
            })}
        </ol>
    );
};

const Linha: React.FC<{ rotulo: string; children: React.ReactNode }> = ({ rotulo, children }) => (
    <div className="flex gap-3 py-1.5 text-sm"><dt className="w-28 shrink-0 text-gray-500">{rotulo}</dt><dd className="min-w-0 flex-1 break-words text-gray-900">{children}</dd></div>
);

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Registrar a compra: online exige a previsão de chegada; física pode já estar em mãos. */
const CompraModal: React.FC<{ r: any; onClose: () => void; onFeito: (nova: any) => void }> = ({ r, onClose, onFeito }) => {
    const [modo, setModo] = useState<'online' | 'fisica'>('online');
    const [previsao, setPrevisao] = useState('');
    const [loja, setLoja] = useState('');
    const [rastreio, setRastreio] = useState('');
    const [obs, setObs] = useState('');
    const [jaChegou, setJaChegou] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const faltaPrevisao = modo === 'online' && !previsao;
    const salvar = async () => {
        setSalvando(true);
        try {
            const dados: api.DadosCompra = { mode: modo, store: loja.trim(), note: obs.trim(), ...(modo === 'online' ? { expectedArrival: previsao, trackingCode: rastreio.trim() } : {}) };
            const nova = await api.setPurchaseRequestStatus(r.id, modo === 'fisica' && jaChegou ? 'Chegou' : 'Comprada', '', dados);
            toast.success(modo === 'fisica' && jaChegou ? `${r.number}: material no almoxarifado — solicitante avisado.` : `${r.number}: compra registrada.`);
            onFeito(nova);
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    return (
        <Modal isOpen onClose={onClose} title="Registrar compra" subtitle={`${r.number} · ${r.name} (${num(r.quantity)} ${r.unit})`} size="md"
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Voltar</Button>
                <Button loading={salvando} disabled={faltaPrevisao} onClick={salvar} data-testid="compra-salvar">Registrar</Button></div>}>
            <div className="space-y-4">
                <div><span className="field-label">Como foi comprado?</span>
                    <Segmented value={modo} onChange={setModo} options={[{ value: 'online', label: '🛒 Online' }, { value: 'fisica', label: '🏬 Loja física' }]} /></div>
                {modo === 'online' ? (
                    <>
                        <Input label="Previsão de chegada *" type="date" min={hojeISO()} value={previsao} onChange={(e) => setPrevisao(e.target.value)} required data-testid="compra-previsao" />
                        <Input label="Loja ou site" value={loja} onChange={(e) => setLoja(e.target.value)} placeholder="Ex.: Kalunga, Mercado Livre" />
                        <Input label="Código de rastreio (opcional)" value={rastreio} onChange={(e) => setRastreio(e.target.value)} />
                        <p className="text-xs text-gray-500">O solicitante enxerga essa previsão e é avisado quando você marcar que o material chegou.</p>
                    </>
                ) : (
                    <>
                        <Input label="Loja" value={loja} onChange={(e) => setLoja(e.target.value)} placeholder="Ex.: Papelaria Aurora" />
                        <label className="flex items-center gap-2 text-sm text-gray-800">
                            <input type="checkbox" checked={jaChegou} onChange={(e) => setJaChegou(e.target.checked)} /> Já estou com o material (avisar o solicitante agora)
                        </label>
                    </>
                )}
                <Textarea label="Observação (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
            </div>
        </Modal>
    );
};

const PrevisaoModal: React.FC<{ r: any; onClose: () => void; onFeito: (nova: any) => void }> = ({ r, onClose, onFeito }) => {
    const [data, setData] = useState(r.expectedArrival ? String(r.expectedArrival).slice(0, 10) : '');
    const [rastreio, setRastreio] = useState(r.trackingCode || '');
    const [obs, setObs] = useState('');
    const [salvando, setSalvando] = useState(false);
    const salvar = async () => {
        setSalvando(true);
        try { onFeito(await api.updatePurchaseRequestForecast(r.id, { expectedArrival: data, trackingCode: rastreio.trim(), note: obs.trim() })); toast.success('Previsão atualizada.'); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    return (
        <Modal isOpen onClose={onClose} title="Atualizar previsão" subtitle={`${r.number} · ${r.name}`} size="sm"
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Voltar</Button><Button loading={salvando} disabled={!data} onClick={salvar}>Salvar</Button></div>}>
            <div className="space-y-3">
                <Input label="Nova previsão de chegada" type="date" value={data} onChange={(e) => setData(e.target.value)} />
                <Input label="Código de rastreio" value={rastreio} onChange={(e) => setRastreio(e.target.value)} />
                <Textarea label="Motivo da mudança (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} rows={2} placeholder="Ex.: atraso da transportadora" />
            </div>
        </Modal>
    );
};

const DetalheModal: React.FC<{ r: any; onClose: () => void; onMudou: (nova: any) => void }> = ({ r, onClose, onMudou }) => {
    const { user } = useAuth();
    const u = user as any;
    const podeAutorizar = hasPermission(u, PERMISSIONS.ORDER_APPROVE);
    const almoxarifado = hasPermission(u, PERMISSIONS.ENTRY_WRITE);
    const dono = r.requestedBy?.id === u?.id;
    const [sub, setSub] = useState<null | 'recusar' | 'compra' | 'previsao'>(null);
    const [motivo, setMotivo] = useState('');
    const [ocupado, setOcupado] = useState(false);

    const mudar = async (status: string, nota = '') => {
        setOcupado(true);
        try { const nova = await api.setPurchaseRequestStatus(r.id, status, nota); toast.success(`${r.number}: ${STATUS_COMPRA[status as keyof typeof STATUS_COMPRA].rotulo.toLowerCase()}.`); onMudou(nova); }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };
    const p = r.productId;
    const acoes: React.ReactNode[] = [];
    if (r.status === 'Pendente' && podeAutorizar) acoes.push(<Button key="aut" loading={ocupado} onClick={() => mudar('Aprovada')} data-testid="sc-autorizar">Autorizar compra</Button>);
    if (['Pendente', 'Aprovada'].includes(r.status) && podeAutorizar) acoes.push(<Button key="nao" variant="outline" onClick={() => { setMotivo(''); setSub('recusar'); }} data-testid="sc-nao-autorizar">Não autorizar</Button>);
    if (r.status === 'Aprovada' && almoxarifado) acoes.push(<Button key="comp" variant="success" onClick={() => setSub('compra')} icon={<IconCart className="h-4 w-4" />} data-testid="sc-registrar-compra">Registrar compra</Button>);
    if (r.status === 'Comprada' && almoxarifado) {
        acoes.push(<Button key="prev" variant="outline" onClick={() => setSub('previsao')}>Atualizar previsão</Button>);
        acoes.push(<Button key="chegou" variant="success" loading={ocupado} onClick={() => mudar('Chegou')} icon={<IconTruck className="h-4 w-4" />} data-testid="sc-chegou">Chegou — avisar solicitante</Button>);
    }
    if (r.status === 'Chegou' && (almoxarifado || dono)) acoes.push(<Button key="ret" loading={ocupado} onClick={() => mudar('Retirada')} data-testid="sc-retirada">Registrar retirada</Button>);
    if ((r.status === 'Pendente' && (dono || podeAutorizar)) || (r.status === 'Aprovada' && podeAutorizar)) acoes.push(<Button key="canc" variant="ghost" loading={ocupado} onClick={() => mudar('Cancelada')}>Cancelar pedido</Button>);

    return (
        <>
            <Modal isOpen onClose={onClose} size="lg" title={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{r.number}</span><BadgeStatus status={r.status} /></span>} subtitle={r.name}
                footer={acoes.length ? <div className="flex flex-wrap justify-end gap-2" data-testid="sc-acoes">{acoes}</div> : undefined}>
                <div className="space-y-4" data-testid="sc-detalhe">
                    <Andamento r={r} />
                    {r.status === 'Comprada' && <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2"><Prazo r={r} className="!text-sm" />{r.trackingCode && <p className="text-xs text-gray-600">Rastreio: <b className="font-mono">{r.trackingCode}</b></p>}</div>}
                    {r.status === 'Chegou' && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">📦 O material chegou ao almoxarifado e está esperando retirada{r.requestedBy?.name ? ` por ${r.requestedBy.name}` : ''}.</p>}
                    <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200 px-3">
                        <Linha rotulo="Quantidade">{num(r.quantity)} {r.unit}</Linha>
                        <Linha rotulo="Tipo">{r.category || 'Uso/Consumo'}{r.urgency === 'Urgente' && <> · <Badge variant="danger">Urgente</Badge></>}{r.urgency === 'Baixa' && ' · urgência baixa'}</Linha>
                        {r.description && <Linha rotulo="Descrição">{r.description}</Linha>}
                        <Linha rotulo="Quem pediu">{r.requestedBy?.name}{r.sectorId?.name && ` · ${r.sectorId.name}`}</Linha>
                        {r.justification && <Linha rotulo="Para quê">{r.justification}</Linha>}
                        <Linha rotulo="Estoque">{p ? `Reposição de “${p.name}” (saldo ${num(p.quantity || 0)} ${p.unit})` : 'Item novo, ainda não cadastrado'}</Linha>
                        <Linha rotulo="Pedido em">{dateTimeBR(r.createdAt)}</Linha>
                    </dl>
                    <div>
                        <h3 className="mb-2 text-sm font-bold text-gray-800">Histórico</h3>
                        <ul className="space-y-2" data-testid="sc-historico">
                            {[...(r.history || [])].reverse().map((h: any, i: number) => (
                                <li key={i} className="flex gap-2 text-sm">
                                    <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                                    <div className="min-w-0"><p className="text-gray-900"><b>{h.kind === 'previsao' ? 'Previsão atualizada' : STATUS_COMPRA[h.status as keyof typeof STATUS_COMPRA]?.rotulo || h.status}</b>{h.byName && <span className="text-gray-500"> · {h.byName}</span>}</p>
                                        <p className="text-xs text-gray-500">{dateTimeBR(h.at)}{h.note ? ` — ${h.note}` : ''}</p></div>
                                </li>
                            ))}
                            {!(r.history || []).length && <li className="text-xs text-gray-500">Sem registros.</li>}
                        </ul>
                    </div>
                </div>
            </Modal>
            {sub === 'recusar' && (
                <Modal isOpen onClose={() => setSub(null)} title="Não autorizar compra" subtitle={`${r.number} · ${r.name}`} size="md"
                    footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setSub(null)}>Voltar</Button>
                        <Button variant="danger" disabled={!motivo.trim()} onClick={async () => { setSub(null); await mudar('Recusada', motivo.trim()); }} data-testid="sc-confirmar-recusa">Não autorizar</Button></div>}>
                    <Textarea label="Motivo (o solicitante vai ver)" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus />
                </Modal>
            )}
            {sub === 'compra' && <CompraModal r={r} onClose={() => setSub(null)} onFeito={(n) => { setSub(null); onMudou(n); }} />}
            {sub === 'previsao' && <PrevisaoModal r={r} onClose={() => setSub(null)} onFeito={(n) => { setSub(null); onMudou(n); }} />}
        </>
    );
};

const PurchaseRequests: React.FC = () => {
    const { user } = useAuth();
    const { sectors } = useData();
    const u = user as any;
    const gestor = hasPermission(u, PERMISSIONS.ENTRY_WRITE) || hasPermission(u, PERMISSIONS.ORDER_APPROVE) || hasPermission(u, PERMISSIONS.ORDER_READ_ALL);
    const [lista, setLista] = useState<any[] | null>(null);
    const [filtros, setFiltros] = useState<FiltrosCompra & { setor?: string }>({ ...FILTROS_VAZIOS, status: 'abertas' });
    const [nova, setNova] = useState(false);
    const [aberta, setAberta] = useState<string | null>(null);
    const busca = useDebounced(filtros.busca, 250);

    const carregar = useCallback(() => api.listPurchaseRequests().then(setLista).catch((e) => { toast.error(e.message); setLista([]); }), []);
    useEffect(() => { carregar(); }, [carregar]);
    // Atualiza sozinho: quem pediu vê o andamento, o almoxarifado vê pedidos novos sem apertar F5
    useEffect(() => { const t = setInterval(carregar, 60000); return () => clearInterval(t); }, [carregar]);

    const set = (p: Partial<FiltrosCompra & { setor?: string }>) => setFiltros((f) => ({ ...f, ...p }));
    const etapas = useMemo(() => contarEtapas(lista || []), [lista]);
    const visiveis = useMemo(() => filtrarSolicitacoes((lista || []).filter((r) => !filtros.setor || r.sectorId?.id === filtros.setor), { ...filtros, busca }), [lista, filtros, busca]);
    const detalhe = (lista || []).find((r) => r.id === aberta) || null;
    const aplicada = (nv: any) => { setLista((l) => (l || []).map((x) => (x.id === nv.id ? nv : x))); };
    const temFiltro = !!(filtros.busca || filtros.categoria || filtros.urgencia || filtros.modalidade || filtros.setor || filtros.soAtrasadas || filtros.status !== 'abertas');
    const tile = (status: string) => () => set({ status, soAtrasadas: false });

    return (
        <div className="space-y-5">
            <PageHeader title="Solicitações de compra" subtitle={gestor ? 'Autorize, compre e acompanhe os pedidos de compra dos setores' : 'Peça o que o almoxarifado não tem e acompanhe cada etapa'}
                actions={<Button onClick={() => setNova(true)} icon={<IconCart className="h-4 w-4" />} data-testid="sc-nova">Nova solicitação</Button>} />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="sc-etapas">
                <StatCard title="Aguardando autorização" value={etapas.autorizar} tone="amber" icon={<IconClock className="h-5 w-5" />} onClick={tile('Pendente')} />
                <StatCard title="Autorizadas, para comprar" value={etapas.comprar} tone="indigo" icon={<IconCart className="h-5 w-5" />} onClick={tile('Aprovada')} />
                <StatCard title="Compradas, a caminho" value={etapas.caminho} tone="sky" icon={<IconTruck className="h-5 w-5" />} onClick={tile('Comprada')} />
                <StatCard title="Chegaram, para retirar" value={etapas.retirar} tone="emerald" icon={<IconCheck className="h-5 w-5" />} onClick={tile('Chegou')} />
            </div>

            <Card>
                <div className="space-y-3 border-b border-gray-100 p-4">
                    <div className="relative">
                        <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input type="search" className="field !pl-9" placeholder="Buscar por código (SC-2026-0012 ou só 12), item, quem pediu, setor, loja, rastreio…"
                            value={filtros.busca} onChange={(e) => set({ busca: e.target.value })} aria-label="Buscar solicitações" data-testid="sc-busca" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6" data-testid="sc-filtros">
                        <select className="field" aria-label="Situação" value={filtros.status} onChange={(e) => set({ status: e.target.value, soAtrasadas: false })}>
                            <option value="abertas">Em andamento</option><option value="">Todas as situações</option>
                            {Object.entries(STATUS_COMPRA).sort((a, b) => a[1].ordem - b[1].ordem).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
                        </select>
                        <select className="field" aria-label="Tipo de compra" value={filtros.categoria} onChange={(e) => set({ categoria: e.target.value })}>
                            <option value="">Todos os tipos</option>{CATEGORIAS_COMPRA.map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <select className="field" aria-label="Urgência" value={filtros.urgencia} onChange={(e) => set({ urgencia: e.target.value })}>
                            <option value="">Qualquer urgência</option>{URGENCIAS.map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <select className="field" aria-label="Modalidade" value={filtros.modalidade} onChange={(e) => set({ modalidade: e.target.value })}>
                            <option value="">Online ou física</option><option value="online">Compra online</option><option value="fisica">Compra física</option>
                        </select>
                        {gestor && (
                            <select className="field" aria-label="Setor" value={filtros.setor || ''} onChange={(e) => set({ setor: e.target.value })}>
                                <option value="">Todos os setores</option>{sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                        )}
                        <label className="flex min-h-[38px] items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700">
                            <input type="checkbox" checked={!!filtros.soAtrasadas} onChange={(e) => set({ soAtrasadas: e.target.checked, status: e.target.checked ? 'Comprada' : 'abertas' })} data-testid="sc-atrasadas" /> Só atrasadas
                        </label>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                        <span data-testid="sc-contagem">{visiveis.length} {visiveis.length === 1 ? 'solicitação' : 'solicitações'}{lista && visiveis.length !== lista.length ? ` de ${lista.length}` : ''}</span>
                        {temFiltro && <button type="button" className="font-semibold text-primary-700 underline" onClick={() => setFiltros({ ...FILTROS_VAZIOS, status: 'abertas' })}>Limpar filtros</button>}
                    </div>
                </div>

                {!lista ? <Spinner label="Carregando..." /> : !visiveis.length ? (
                    <EmptyState title="Nenhuma solicitação encontrada" description={temFiltro ? 'Tente outro código, termo ou limpe os filtros.' : 'Quando alguém pedir uma compra, ela aparece aqui.'}
                        action={<Button onClick={() => setNova(true)}>Nova solicitação</Button>} />
                ) : (
                    <>
                    {/* Celular: um cartão por solicitação, com a situação sempre à vista */}
                    <ul className="divide-y divide-gray-100 md:hidden" data-testid="sc-cartoes">
                        {visiveis.map((r) => (
                            <li key={r.id}>
                                <button type="button" onClick={() => setAberta(r.id)} className="block w-full px-4 py-3 text-left active:bg-gray-50" data-testid="sc-cartao">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-sm font-bold text-primary-700">{r.number}</span>
                                        <BadgeStatus status={r.status} />
                                    </div>
                                    <p className="mt-1 font-semibold text-gray-900 break-words">{r.name} {r.urgency === 'Urgente' && <Badge variant="danger">Urgente</Badge>}</p>
                                    <p className="text-xs text-gray-500">{num(r.quantity)} {r.unit} · {r.category || 'Uso/Consumo'} · {r.requestedBy?.name}{r.sectorId?.name ? ` (${r.sectorId.name})` : ''}</p>
                                    <Prazo r={r} className="mt-1" />
                                    {r.status === 'Recusada' && r.decisionNote && <p className="mt-1 text-xs text-rose-700 break-words">{r.decisionNote}</p>}
                                    {r.status === 'Chegou' && <p className="mt-1 text-xs font-semibold text-emerald-700">📦 retirar no almoxarifado</p>}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className="hidden overflow-x-auto md:block">
                        <table className="table-base" data-testid="sc-tabela">
                            <thead><tr><th>Código</th><th>Item</th><th className="!text-right">Qtd.</th><th>Quem pediu</th><th>Situação</th></tr></thead>
                            <tbody>
                                {visiveis.map((r) => (
                                    <tr key={r.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setAberta(r.id)} tabIndex={0} role="button"
                                        onKeyDown={(e) => { if (e.key === 'Enter') setAberta(r.id); }} data-testid="sc-linha">
                                        <td className="whitespace-nowrap"><span className="font-mono text-sm font-bold text-primary-700">{r.number}</span><span className="block text-xs text-gray-500">{dateBR(r.createdAt)}</span></td>
                                        <td>
                                            <p className="font-semibold text-gray-900 break-words">{r.name} {r.urgency === 'Urgente' && <Badge variant="danger">Urgente</Badge>}</p>
                                            <p className="text-xs text-gray-500">{r.category || 'Uso/Consumo'}{r.productId ? ' · reposição' : ' · item novo'}</p>
                                        </td>
                                        <td className="text-right whitespace-nowrap">{num(r.quantity)} <span className="text-xs text-gray-500">{r.unit}</span></td>
                                        <td className="text-sm">{r.requestedBy?.name}{r.sectorId?.name && <span className="block text-xs text-gray-500">{r.sectorId.name}</span>}</td>
                                        <td><BadgeStatus status={r.status} /><Prazo r={r} className="mt-1" />
                                            {r.status === 'Recusada' && r.decisionNote && <p className="mt-1 text-xs text-rose-700 break-words">{r.decisionNote}</p>}
                                            {r.status === 'Chegou' && <p className="mt-1 text-xs font-semibold text-emerald-700">📦 retirar no almoxarifado</p>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    </>
                )}
            </Card>

            <Modal isOpen={nova} onClose={() => setNova(false)} title="Nova solicitação de compra" size="xl">
                <Formulario onCancelar={() => setNova(false)} onCriada={(criada) => { setNova(false); carregar().then(() => setAberta(criada.id)); }} />
            </Modal>
            {detalhe && <DetalheModal r={detalhe} onClose={() => setAberta(null)} onMudou={(nv) => { aplicada(nv); carregar(); }} />}
        </div>
    );
};

export default PurchaseRequests;
