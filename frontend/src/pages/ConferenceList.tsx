import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { PageHeader, EmptyState, Segmented, Spinner, StatCard } from '../components/ui/Common';
import { IconSearch, IconCheck, IconAlert } from '../components/ui/Icons';
import { useData } from '../context/DataContext';
import * as api from '../lib/api';
import type { ConferenceItem, ConferenceListFull } from '../lib/api';
import { filtrarConferencia, quantidadeEscrita, rotuloDecisao, linhaParaPlanilha, CABECALHO_PLANILHA } from '../lib/conferencia';
import { downloadXLSX } from '../lib/print';
import { cn } from '../components/ui/cn';

const COR: Record<string, any> = { Pendente: 'warning', Vinculado: 'success', Novo: 'info', Ignorado: 'secondary' };
const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString('pt-BR');

/** Escolher outro produto do estoque quando a sugestão automática não acertou. */
const BuscarProduto: React.FC<{ item: ConferenceItem; onEscolher: (id: string) => void; onClose: () => void }> = ({ item, onEscolher, onClose }) => {
    const { products } = useData();
    const [q, setQ] = useState(item.name.split(' ').slice(0, 2).join(' '));
    const achados = useMemo(() => {
        const t = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean);
        if (!t.length) return [];
        return products.filter((p: any) => p.isActive !== false && t.every((x) => `${p.name} ${p.description || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(x))).slice(0, 30);
    }, [q, products]);
    return (
        <Modal isOpen onClose={onClose} title="Escolher produto do estoque" subtitle={`Escrito: ${item.name}${item.brand ? ` · ${item.brand}` : ''}${item.spec ? ` · ${item.spec}` : ''}`} size="lg">
            <Input label="Buscar no estoque" value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Parte do nome, marca, tamanho…" data-testid="cf-buscar-produto" />
            <ul className="mt-3 max-h-[50vh] divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
                {achados.map((p: any) => (
                    <li key={p.id}>
                        <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-gray-50" onClick={() => onEscolher(p.id)}>
                            <span className="min-w-0"><span className="block font-semibold text-gray-900 break-words">{p.name}</span>{p.description && <span className="block text-xs text-gray-500 break-words">{p.description}</span>}</span>
                            <span className="shrink-0 text-xs text-gray-600">{num(p.quantity || 0)} {p.unit}</span>
                        </button>
                    </li>
                ))}
                {!achados.length && <li className="px-3 py-6 text-center text-sm text-gray-500">Nenhum produto encontrado com esses termos.</li>}
            </ul>
        </Modal>
    );
};

const ConferenceListPage: React.FC = () => {
    const [resumos, setResumos] = useState<api.ConferenceListSummary[] | null>(null);
    const [lista, setLista] = useState<ConferenceListFull | null>(null);
    const [busca, setBusca] = useState('');
    const [decisao, setDecisao] = useState('Pendente');
    const [soDuvidas, setSoDuvidas] = useState(false);
    const [procurando, setProcurando] = useState<ConferenceItem | null>(null);
    const [mostrarRiscados, setMostrarRiscados] = useState(false);
    const [ocupado, setOcupado] = useState(0);

    const abrir = useCallback((id: string) => api.getConferenceList(id).then(setLista).catch((e) => toast.error(e.message)), []);
    const carregar = useCallback(async () => {
        try { const r = await api.listConferenceLists(); setResumos(r); if (r.length) await abrir(r[0].id); } catch (e: any) { toast.error(e.message); setResumos([]); }
    }, [abrir]);
    useEffect(() => { carregar(); }, [carregar]);

    const importar = async () => { try { await api.importConferenceList(); toast.success('Lista carregada.'); await carregar(); } catch (e: any) { toast.error(e.message); } };

    const decidir = async (it: ConferenceItem, d: { decision: string; productId?: string | null; confirmedQuantity?: number | null }) => {
        if (!lista) return;
        setOcupado(it.ref);
        try { await api.setConferenceItem(lista.id, it.ref, d); await abrir(lista.id); } catch (e: any) { toast.error(e.message); } finally { setOcupado(0); }
    };

    const visiveis = useMemo(() => (lista ? filtrarConferencia(lista.items, { busca, decisao, soDuvidas }) : []), [lista, busca, decisao, soDuvidas]);
    const exportar = () => lista && downloadXLSX('conferencia-lista-almoxarifado', CABECALHO_PLANILHA, lista.items.map(linhaParaPlanilha), undefined, lista.name);

    if (!resumos) return <Spinner label="Carregando..." />;
    if (!resumos.length) return (
        <div className="space-y-5">
            <PageHeader title="Conferência de lista" subtitle="Compare uma lista escrita à mão com os nomes do estoque" />
            <Card><EmptyState title="Nenhuma lista carregada" description="A lista do almoxarifado (contagem manuscrita, itens não riscados) acompanha o sistema. Carregue para começar a conferir."
                action={<Button onClick={importar} data-testid="cf-carregar">Carregar a lista do almoxarifado</Button>} /></Card>
        </div>
    );
    if (!lista) return <Spinner label="Abrindo a lista..." />;
    const pr = lista.progresso;

    return (
        <div className="space-y-5">
            <PageHeader title="Conferência de lista" subtitle={lista.name}
                actions={<Button variant="outline" onClick={exportar}>Baixar planilha</Button>} />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="cf-resumo">
                <StatCard title="Pendentes" value={pr.Pendente} tone="amber" onClick={() => setDecisao('Pendente')} />
                <StatCard title="Vinculados ao estoque" value={pr.Vinculado} tone="emerald" onClick={() => setDecisao('Vinculado')} />
                <StatCard title="Itens novos" value={pr.Novo} tone="sky" onClick={() => setDecisao('Novo')} />
                <StatCard title="Ignorados" value={pr.Ignorado} tone="indigo" onClick={() => setDecisao('Ignorado')} />
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={pr.feitas} aria-valuemax={pr.total} aria-label="Andamento da conferência">
                <div className="h-full bg-primary-600 transition-all" style={{ width: `${pr.total ? (pr.feitas / pr.total) * 100 : 0}%` }} />
            </div>

            <Card>
                <div className="space-y-3 border-b border-gray-100 p-4">
                    <div className="relative">
                        <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input type="search" className="field !pl-9" placeholder="Buscar item, marca, tamanho…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar na lista" data-testid="cf-busca" />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Segmented value={decisao} onChange={setDecisao} options={[{ value: 'Pendente', label: 'Pendentes' }, { value: '', label: 'Todos' }, { value: 'Vinculado', label: 'Vinculados' }, { value: 'Novo', label: 'Novos' }, { value: 'Ignorado', label: 'Ignorados' }]} />
                        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={soDuvidas} onChange={(e) => setSoDuvidas(e.target.checked)} /> Só com dúvida de leitura</label>
                        <span className="ml-auto text-xs text-gray-500" data-testid="cf-contagem">{visiveis.length} de {lista.items.length}</span>
                    </div>
                </div>
                {!visiveis.length ? <EmptyState title={decisao === 'Pendente' && !busca ? 'Tudo conferido!' : 'Nada encontrado'} description="Troque o filtro para ver outras linhas." /> : (
                    <ul className="divide-y divide-gray-100" data-testid="cf-lista">
                        {visiveis.map((it) => (
                            <li key={it.ref} className="space-y-2 px-4 py-3" data-testid="cf-linha">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-gray-900 break-words"><span className="mr-2 font-mono text-xs text-gray-400">#{it.ref}</span>{it.name}</p>
                                        <p className="text-xs text-gray-600 break-words">{[it.brand, it.spec].filter(Boolean).join(' · ')}</p>
                                        <p className="mt-0.5 text-sm"><b>{quantidadeEscrita(it)}</b> <span className="text-xs text-gray-500">— pág. {it.page} do PDF</span></p>
                                        {(it.mark || it.note) && <p className="text-xs text-gray-500">Papel: {[it.mark, it.note].filter(Boolean).join(' · ')}</p>}
                                        {it.check && <p className="flex items-center gap-1 text-xs font-semibold text-amber-700"><IconAlert className="h-3.5 w-3.5" /> {it.check}</p>}
                                    </div>
                                    <Badge variant={COR[it.decision]}>{rotuloDecisao(it.decision)}</Badge>
                                </div>

                                {it.decision === 'Vinculado' && it.produto && (
                                    <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                                        <IconCheck className="mr-1 inline h-4 w-4" /> <b>{it.produto.name}</b> · no sistema: {num(it.produto.quantity)} {it.produto.unit}{it.produto.looseQuantity ? ` + ${num(it.produto.looseQuantity)} avulsas` : ''}
                                    </p>
                                )}
                                {it.decision === 'Pendente' && (
                                    <div className="space-y-1.5">
                                        {it.sugestoes.length ? it.sugestoes.map((s) => (
                                            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2" data-testid="cf-sugestao">
                                                <div className="min-w-0"><p className="text-sm font-semibold text-gray-900 break-words">{s.name}</p>
                                                    <p className="text-xs text-gray-500">{s.category && `${s.category} · `}no sistema: {num(s.quantity)} {s.unit} · {Math.round(s.score * 100)}% parecido</p></div>
                                                <Button size="sm" variant="outline" loading={ocupado === it.ref} onClick={() => decidir(it, { decision: 'Vinculado', productId: s.id })}>É este</Button>
                                            </div>
                                        )) : <p className="text-xs italic text-gray-500">Nenhum produto parecido no estoque.</p>}
                                    </div>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    {it.decision === 'Pendente' ? (<>
                                        <Button size="sm" variant="ghost" onClick={() => setProcurando(it)}>Buscar outro produto</Button>
                                        <Button size="sm" variant="ghost" onClick={() => decidir(it, { decision: 'Novo' })}>Item novo (não existe no estoque)</Button>
                                        <Button size="sm" variant="ghost" onClick={() => decidir(it, { decision: 'Ignorado' })}>Ignorar</Button>
                                    </>) : <Button size="sm" variant="ghost" onClick={() => decidir(it, { decision: 'Pendente' })}>Desfazer</Button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <Card>
                <button type="button" className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-gray-800" onClick={() => setMostrarRiscados((v) => !v)} aria-expanded={mostrarRiscados}>
                    <span>Itens riscados no papel (fora da lista) — {lista.struck.length}</span><span className="text-xs text-gray-500">{mostrarRiscados ? 'esconder' : 'ver'}</span>
                </button>
                {mostrarRiscados && (
                    <ul className={cn('divide-y divide-gray-100 border-t border-gray-100')}>
                        {lista.struck.map((s, i) => <li key={i} className="px-4 py-2 text-sm text-gray-700"><span className="line-through">{s.text}</span> <span className="text-xs text-gray-500">· pág. {s.page} · {s.how}{s.tick ? ' · ✓' : ''}</span></li>)}
                    </ul>
                )}
            </Card>

            {procurando && <BuscarProduto item={procurando} onClose={() => setProcurando(null)} onEscolher={async (id) => { const it = procurando; setProcurando(null); await decidir(it, { decision: 'Vinculado', productId: id }); }} />}
        </div>
    );
};

export default ConferenceListPage;
