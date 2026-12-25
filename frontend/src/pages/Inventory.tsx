import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Badge } from '../components/ui/Badge';
import { PageHeader, EmptyState, StatCard, Segmented, Spinner, useDebounced } from '../components/ui/Common';
import { IconCheck, IconPlus, IconSearch, IconAlert, IconPrint, IconDownload, IconBox, IconX, IconCamera } from '../components/ui/Icons';
import { CameraScanner } from '../components/CameraScanner';
import { cn } from '../components/ui/cn';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { brl, dateTimeBR, normalize, num, round2 } from '../lib/format';
import { isFractionable, perPack } from '../lib/units';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { printReport, downloadCSV, csvNum } from '../lib/print';
import {
    listStockCounts, createStockCount, getStockCount, countStockItem, applyStockCount, cancelStockCount,
    getStockCountChanges, syncStockCount, StockCountDoc, StockCountItem,
} from '../lib/api';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { SearchSelect } from '../components/ui/SearchSelect';

type Filtro = 'todos' | 'pendentes' | 'divergentes' | 'ok';

/** Saldo em unidades básicas (embalagens × fração + avulsas). */
const unidades = (p: any, emb: number, avulsas: number) => (Number(emb) || 0) * perPack(p) + (isFractionable(p) ? Number(avulsas) || 0 : 0);
const diferencaEmbalagens = (item: StockCountItem) => {
    const p = item.productId;
    if (item.countedQuantity === null || item.countedQuantity === undefined) return null;
    const antes = unidades(p, item.expectedQuantity, item.expectedLoose);
    const depois = unidades(p, item.countedQuantity, item.countedLoose);
    return round2((depois - antes) / perPack(p));
};

const Inventory: React.FC = () => {
    const confirm = useConfirm();
    const { user } = useAuth();
    const { categories, refresh } = useData();
    const podeAplicar = hasPermission(user as any, PERMISSIONS.INVENTORY_APPLY as any);

    const [contagens, setContagens] = useState<StockCountDoc[]>([]);
    const [atual, setAtual] = useState<StockCountDoc | null>(null);
    const [carregando, setCarregando] = useState(true);
    const [novaAberta, setNovaAberta] = useState(false);
    const [nome, setNome] = useState('');
    const [cega, setCega] = useState(false);   // padrão: conferência com o saldo à vista
    const [escopo, setEscopo] = useState<string[]>([]);
    const [busca, setBusca] = useState('');
    const [camera, setCamera] = useState(false);
    const [filtro, setFiltro] = useState<Filtro>('todos');
    const [mostrarSaldo, setMostrarSaldo] = useState(true);
    const [ultimaSync, setUltimaSync] = useState<string>(new Date().toISOString());
    const [aviso, setAviso] = useState('');
    const [sincronizando, setSincronizando] = useState(false);
    const [salvando, setSalvando] = useState('');
    const [aplicando, setAplicando] = useState(false);
    const [confirmar, setConfirmar] = useState(false);
    const [resultado, setResultado] = useState<any[] | null>(null);
    const codigoRef = useRef<HTMLInputElement>(null);
    const q = useDebounced(normalize(busca), 150);

    const carregar = async (idDesejado?: string) => {
        setCarregando(true);
        try {
            const lista = await listStockCounts();                       // resumo (rápido)
            setContagens(lista);
            const escolhida = lista.find((c) => c.id === (idDesejado || atual?.id)) || lista.find((c) => c.status === 'Em contagem') || lista[0];
            if (escolhida) {
                const completa = await getStockCount(escolhida.id);      // itens só da contagem aberta
                setAtual(completa);
                setUltimaSync(new Date().toISOString());
            } else setAtual(null);
        } catch (e: any) { toast.error(e.message); } finally { setCarregando(false); }
    };
    useEffect(() => { carregar(); }, []); // eslint-disable-line

    const trocarContagem = async (id: string) => {
        setCarregando(true);
        try { setAtual(await getStockCount(id)); setUltimaSync(new Date().toISOString()); }
        catch (e: any) { toast.error(e.message); } finally { setCarregando(false); }
    };

    /** Atualização automática: traz o que outras pessoas contaram, sem apagar o que você digita. */
    useEffect(() => {
        if (!atual || atual.status !== 'Em contagem') return;
        const id = window.setInterval(async () => {
            try {
                const mudou = await getStockCountChanges(atual.id, ultimaSync);
                setUltimaSync(new Date().toISOString());
                if (!mudou.items.length) return;
                // nomes lidos da resposta (fora do setState, que o React executa depois)
                const nomes = new Set<string>(mudou.items.map((i: any) => i.countedBy?.name).filter(Boolean));
                setAtual((prev) => {
                    if (!prev) return prev;
                    const porProduto = new Map(mudou.items.map((i: any) => [i.productId?.id || i.productId, i]));
                    return {
                        ...prev,
                        items: prev.items.map((i) => {
                            const novo: any = porProduto.get((i.productId as any)?.id);
                            if (!novo) return i;
                            return { ...i, ...novo };
                        }),
                    };
                });
                if (nomes.size) setAviso(`${[...nomes].join(', ')} acabou de contar ${mudou.items.length} item(ns)`);
                window.setTimeout(() => setAviso(""), 12000);
            } catch { /* silencioso: a contagem continua funcionando offline */ }
        }, 8000);
        return () => window.clearInterval(id);
    }, [atual?.id, atual?.status, ultimaSync]); // eslint-disable-line

    const itens = useMemo(() => {
        if (!atual) return [];
        return atual.items.filter((i) => {
            const contado = i.countedQuantity !== null && i.countedQuantity !== undefined;
            const dif = diferencaEmbalagens(i);
            if (filtro === 'pendentes' && contado) return false;
            if (filtro === 'divergentes' && (!contado || dif === 0)) return false;
            if (filtro === 'ok' && (!contado || dif !== 0)) return false;
            if (!q) return true;
            return normalize(`${i.productId?.name} ${(i.productId?.aliases || []).join(' ')} ${i.productId?.barcode || ''}`).includes(q);
        });
    }, [atual, filtro, q]);

    const pg = usePagination(itens, 50, `${filtro}|${q}|${atual?.id}`);

    const resumo = useMemo(() => {
        if (!atual) return { total: 0, contados: 0, divergentes: 0, valor: 0, acuracidade: 0 };
        const contados = atual.items.filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined);
        const divergentes = contados.filter((i) => diferencaEmbalagens(i) !== 0);
        const valor = divergentes.reduce((s, i) => s + (diferencaEmbalagens(i) || 0) * (i.productId?.price || 0), 0);
        return {
            total: atual.items.length, contados: contados.length, divergentes: divergentes.length,
            valor: round2(valor), acuracidade: contados.length ? Math.round(((contados.length - divergentes.length) / contados.length) * 100) : 0,
        };
    }, [atual]);

    const registrar = async (item: StockCountItem, emb: string, avulsas: string) => {
        if (!atual) return;
        const id = item.productId.id;
        setSalvando(id);
        try {
            const r = await countStockItem(atual.id, {
                productId: id,
                countedQuantity: emb === '' ? null : Math.max(0, parseInt(emb, 10) || 0),
                countedLoose: Math.max(0, parseInt(avulsas, 10) || 0),
            });
            setAtual((prev) => (prev ? { ...prev, items: prev.items.map((i) => ((i.productId as any)?.id === id ? { ...i, ...r.item } : i)) } : prev));
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(''); }
    };

    const abrirContagem = async () => {
        try {
            const doc = await createStockCount({ name: nome, categories: escopo, blind: cega });
            setMostrarSaldo(!cega);
            toast.success('Contagem aberta. O estoque só muda ao conciliar no final.');
            setNovaAberta(false); setNome(''); setEscopo([]);
            setContagens((p) => [doc, ...p]); setAtual(doc); setFiltro('todos'); setUltimaSync(new Date().toISOString());
        } catch (e: any) { toast.error(e.message); }
    };

    const conciliar = async () => {
        if (!atual) return;
        setConfirmar(false); setAplicando(true);
        try {
            const r = await applyStockCount(atual.id);
            toast.success(r.message);
            setResultado(r.adjustments);
            setAtual(r.count);
            await refresh(['products'] as any);
            await carregar();
        } catch (e: any) { toast.error(e.message); } finally { setAplicando(false); }
    };

    const porCodigo = async (codigo: string) => {
        if (!atual) return;
        const alvo = atual.items.find((i) => (i.productId?.barcode || '') === codigo.trim());
        if (!alvo) { toast.error('Código de barras não encontrado nesta contagem.'); return; }
        setBusca(alvo.productId.name); setFiltro('todos');
        toast.success(`${alvo.productId.name} — digite a quantidade contada.`);
    };

    const linhasRelatorio = () => (atual?.items || [])
        .filter((i) => i.countedQuantity !== null && i.countedQuantity !== undefined)
        .map((i) => {
            const dif = diferencaEmbalagens(i) || 0;
            return [i.productId?.name, i.productId?.unit, `${i.expectedQuantity}${i.expectedLoose ? ` + ${i.expectedLoose}` : ''}`,
                `${i.countedQuantity}${i.countedLoose ? ` + ${i.countedLoose}` : ''}`, num(dif, dif % 1 ? 2 : 0),
                brl(dif * (i.productId?.price || 0)), i.countedBy?.name || '', dateTimeBR(i.countedAt)];
        });

    if (carregando) return <Spinner label="Carregando inventário..." />;

    return (
        <div className="space-y-5">
            <PageHeader title="Inventário" icon={<IconBox />}
                subtitle="Contagem física para alinhar o estoque real com o sistema. Nada muda no estoque até a conciliação."
                actions={<>
                    {contagens.length > 0 && (
                        <SearchSelect
                            className="w-full sm:w-80"
                            value={atual?.id || ''}
                            onChange={trocarContagem}
                            options={contagens.map((c) => ({
                                value: c.id,
                                label: c.name,
                                description: `${c.status} · aberta em ${dateTimeBR(c.createdAt)}${c.startedBy?.name ? ` por ${c.startedBy.name}` : ''}`,
                                meta: c.totalItems ? `${c.countedItems || 0}/${c.totalItems}` : undefined,
                                keywords: c.status,
                            }))}
                            recent={contagens.filter((c) => c.status === 'Em contagem').map((c) => c.id)}
                            recentLabel="Em contagem"
                            placeholder="Escolha a contagem"
                            searchPlaceholder="Buscar contagem pelo nome ou situação..."
                            emptyText="Nenhuma contagem encontrada."
                        />
                    )}
                    <Button icon={<IconPlus className="h-4 w-4" />} onClick={() => setNovaAberta(true)}>Nova contagem</Button>
                </>} />

            {!atual ? (
                <Card><EmptyState title="Nenhuma contagem ainda" description="Comece por uma categoria (contagem cíclica): é mais rápido e não para o almoxarifado." action={<Button onClick={() => setNovaAberta(true)}>Abrir contagem</Button>} /></Card>
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard title="Progresso" value={`${resumo.contados}/${resumo.total}`} description={`${Math.round((resumo.contados / Math.max(1, resumo.total)) * 100)}% contado`} icon={<IconCheck />} tone="sky" />
                        <StatCard title="Divergências" value={resumo.divergentes} description="Itens diferentes do sistema" icon={<IconAlert />} tone="amber" />
                        <StatCard title="Acurácia" value={`${resumo.acuracidade}%`} description="Itens conferindo entre os contados" icon={<IconCheck />} tone="emerald" />
                        <StatCard title="Impacto financeiro" value={brl(resumo.valor)} description={resumo.valor >= 0 ? 'Sobra em relação ao sistema' : 'Falta em relação ao sistema'} icon={<IconBox />} tone={resumo.valor < 0 ? 'rose' : 'emerald'} />
                    </div>

                    <Card className="p-4 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={atual.status === 'Em contagem' ? 'warning' : atual.status === 'Conciliado' ? 'success' : 'secondary'}>{atual.status}</Badge>
                            <span className="text-sm text-gray-600">{atual.name} · aberta em {dateTimeBR(atual.createdAt)} por {atual.startedBy?.name || '—'}</span>
                            {atual.blind && <Badge variant="info">Contagem cega</Badge>}
                            {atual.scopeCategories?.length > 0 && <span className="text-xs text-gray-500">Escopo: {atual.scopeCategories.map((c) => c.name).join(', ')}</span>}
                        </div>
                        {aviso && (
                            <p className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />{aviso}
                            </p>
                        )}
                        {atual.status === 'Em contagem' && (
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                                <Input containerClassName="lg:col-span-5" placeholder="Buscar produto..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                                <input ref={codigoRef} className="field lg:col-span-3 font-mono" placeholder="Bipe o código de barras" inputMode="numeric"
                                    onKeyDown={(e) => { if (e.key === 'Enter') { porCodigo((e.target as HTMLInputElement).value); (e.target as HTMLInputElement).value = ''; } }} aria-label="Código de barras" />
                                <Button variant="outline" className="lg:col-span-1" icon={<IconCamera className="h-4 w-4" />} onClick={() => setCamera(true)} aria-label="Ler código de barras com a câmera">Câmera</Button>
                                <CameraScanner open={camera} onClose={() => setCamera(false)} alvo="barras" title="Contagem: ler código de barras" onResult={porCodigo} />
                                <label className="lg:col-span-12 flex items-center gap-2 text-sm text-gray-700">
                                    <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={mostrarSaldo} onChange={(e) => setMostrarSaldo(e.target.checked)} disabled={atual.blind} />
                                    Mostrar o saldo do sistema ao lado de cada item {atual.blind && <span className="text-xs text-gray-600">(indisponível: esta contagem foi aberta como cega)</span>}
                                </label>
                                <div className="lg:col-span-12">
                                    <Segmented value={filtro} onChange={setFiltro} className="w-full" options={[
                                        { value: 'pendentes', label: 'A contar' }, { value: 'divergentes', label: 'Divergentes' },
                                        { value: 'ok', label: 'Conferem' }, { value: 'todos', label: 'Todos' },
                                    ]} />
                                </div>
                            </div>
                        )}
                    </Card>

                    <Card>
                        <CardHeader
                            title={`${itens.length} produto(s) · ${resumo.contados} de ${resumo.total} contados`}
                            subtitle={atual.blind && atual.status === 'Em contagem'
                                ? 'Contagem cega: o saldo do sistema aparece só depois que você digita a contagem'
                                : 'O saldo do sistema aparece ao lado para conferência'}
                            actions={<>
                                {atual.status === 'Em contagem' && (
                                    <Button size="sm" variant="ghost" loading={sincronizando} onClick={async () => {
                                        setSincronizando(true);
                                        try {
                                            const r = await syncStockCount(atual.id);
                                            setAtual(r.count);
                                            toast.success(r.added ? `${r.added} produto(s) novo(s) incluído(s) na contagem.` : 'Nenhum produto novo para incluir.');
                                        } catch (e: any) { toast.error(e.message); } finally { setSincronizando(false); }
                                    }}>Incluir produtos novos</Button>
                                )}
                                <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={() => downloadCSV(`inventario_${atual.name}`,
                                    ['Produto', 'Unidade', 'Sistema', 'Contado', 'Diferença', 'Valor', 'Contado por', 'Quando'],
                                    linhasRelatorio().map((l) => [l[0], l[1], l[2], l[3], csvNum(Number(String(l[4]).replace(',', '.')) || 0, 2), csvNum(0), l[6], l[7]]))}>CSV</Button>
                                <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => printReport('Relatório de inventário', `${atual.name} · acurácia ${resumo.acuracidade}%`,
                                    ['Produto', 'Unid.', 'Sistema', 'Contado', 'Diferença', 'Valor', 'Contado por', 'Quando'], linhasRelatorio(), { align: ['l', 'c', 'r', 'r', 'r', 'r', 'l', 'l'] })}>PDF</Button>
                            </>} />
                        <div className="divide-y divide-gray-100">
                            {pg.pageItems.map((item) => {
                                const p = item.productId;
                                const dif = diferencaEmbalagens(item);
                                const contado = item.countedQuantity !== null && item.countedQuantity !== undefined;
                                const mostrarSistema = (!atual.blind && mostrarSaldo) || atual.status !== 'Em contagem' || contado;
                                return (
                                    <div key={p.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-3', contado && dif !== 0 && 'bg-amber-50/60', contado && dif === 0 && 'bg-emerald-50/40')}>
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-gray-900 break-words">{p.name}</p>
                                            {p.description && p.description !== p.name && <p className="text-xs text-gray-600 break-words">{p.description}</p>}
                                            <p className="text-xs text-gray-500">
                                                {p.category?.name || 'Sem categoria'} · {p.unit}
                                                {isFractionable(p) ? ` · 1 ${p.unit} = ${perPack(p)} ${p.fractionUnit}` : ''}
                                                {p.barcode ? ` · EAN ${p.barcode}` : ''}
                                                {item.countedBy?.name ? ` · contado por ${item.countedBy.name}${item.countedAt ? ` em ${dateTimeBR(item.countedAt)}` : ''}` : ''}
                                            </p>
                                        </div>
                                        <div className="w-28 shrink-0 text-right">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">No sistema</p>
                                            {mostrarSistema ? (
                                                <>
                                                    <p className="text-base font-black text-gray-800">
                                                        {item.expectedQuantity}{item.expectedLoose ? ` + ${item.expectedLoose}` : ''}
                                                        <span className="ml-1 text-[11px] font-semibold uppercase text-gray-500">{p.unit}</span>
                                                    </p>
                                                    {p.reservedUnits > 0 && (
                                                        <p className="text-[10px] font-semibold text-amber-700" title="Separado para pedidos autorizados; continua na prateleira e entra na contagem">
                                                            inclui {Math.round((p.reservedUnits / perPack(p)) * 100) / 100} reservado(s)
                                                        </p>
                                                    )}
                                                </>
                                            ) : <p className="text-sm font-semibold text-gray-400">oculto</p>}
                                        </div>
                                        {atual.status === 'Em contagem' ? (
                                            <div className="flex items-center gap-2">
                                                <input type="number" min={0} defaultValue={item.countedQuantity ?? ''} placeholder={p.unit}
                                                    className="field !w-24 text-center" aria-label={`Contagem de ${p.name}`}
                                                    onBlur={(e) => registrar(item, e.target.value, String(item.countedLoose || 0))}
                                                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                                                {isFractionable(p) && (
                                                    <input type="number" min={0} defaultValue={item.countedLoose || ''} placeholder={p.fractionUnit}
                                                        className="field !w-24 text-center" aria-label={`Avulsas de ${p.name}`}
                                                        onBlur={(e) => registrar(item, String(item.countedQuantity ?? ''), e.target.value)} />
                                                )}
                                                {salvando === p.id && <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />}
                                                {contado && dif !== 0 && <Badge variant="warning">{dif! > 0 ? '+' : ''}{num(dif!, dif! % 1 ? 2 : 0)}</Badge>}
                                                {contado && dif === 0 && <Badge variant="success">ok</Badge>}
                                            </div>
                                        ) : (
                                            <div className="text-right text-sm">
                                                <p className="font-bold text-gray-900">{item.countedQuantity ?? '—'}{item.countedLoose ? ` + ${item.countedLoose}` : ''}</p>
                                                {dif !== null && dif !== 0 && <p className="text-xs font-semibold text-amber-700">{dif > 0 ? '+' : ''}{num(dif, dif % 1 ? 2 : 0)} {p.unit}</p>}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {!itens.length && <EmptyState title="Nada aqui" description="Troque o filtro para ver os demais itens." className="py-10" />}
                        </div>
                        <div className="border-t border-gray-100 px-4">
                            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                        </div>
                    </Card>

                    {atual.status === 'Em contagem' && (
                        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-gray-600">
                                {podeAplicar
                                    ? 'Conferiu tudo? A conciliação ajusta o estoque para o valor contado e encerra a contagem.'
                                    : 'Quem conta não aplica o ajuste: peça ao administrador ou ao aprovador para conciliar.'}
                            </p>
                            <div className="flex gap-2">
                                <Button variant="ghost" className="text-red-600" icon={<IconX className="h-4 w-4" />}
                                    onClick={async () => {
                                        if (!(await confirm({ title: 'Cancelar esta contagem?', message: 'O que já foi contado será descartado e nada será ajustado no estoque.', danger: true, confirmLabel: 'Cancelar contagem', cancelLabel: 'Voltar' }))) return;
                                        await cancelStockCount(atual.id); await carregar();
                                    }}>Cancelar contagem</Button>
                                <Button variant="success" icon={<IconCheck className="h-4 w-4" />} loading={aplicando} disabled={!podeAplicar || !resumo.contados} onClick={() => setConfirmar(true)}>
                                    Conciliar e ajustar estoque
                                </Button>
                            </div>
                        </Card>
                    )}
                </>
            )}

            <Modal isOpen={novaAberta} onClose={() => setNovaAberta(false)} size="md" title="Nova contagem"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNovaAberta(false)}>Cancelar</Button><Button onClick={abrirContagem}>Abrir contagem</Button></div>}>
                <div className="space-y-4">
                    <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Contagem de limpeza — setembro" />
                    <div>
                        <p className="field-label">Escopo (recomendado: uma categoria por vez)</p>
                        <div className="flex flex-wrap gap-2">
                            {categories.map((c) => (
                                <button key={c.id} type="button" onClick={() => setEscopo((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                                    className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', escopo.includes(c.id) ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 text-gray-700')}>
                                    {c.name}
                                </button>
                            ))}
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{escopo.length ? `${escopo.length} categoria(s) selecionada(s)` : 'Nenhuma selecionada = todos os produtos ativos'}</p>
                    </div>
                    <label className="flex items-start gap-3 rounded-xl border border-gray-200 p-3">
                        <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={cega} onChange={(e) => setCega(e.target.checked)} />
                        <span>
                            <span className="block font-bold text-gray-900">Contagem cega (opcional)</span>
                            <span className="block text-xs text-gray-500">Oculta o saldo do sistema durante a contagem — quem conta não é influenciado pelo número esperado.</span>
                        </span>
                    </label>
                </div>
            </Modal>

            <Modal isOpen={confirmar} onClose={() => setConfirmar(false)} size="sm" title="Conciliar inventário?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirmar(false)}>Voltar</Button><Button variant="success" onClick={conciliar}>Ajustar estoque</Button></div>}>
                <p className="text-sm text-gray-600">
                    O estoque de <b>{resumo.contados} produto(s) contados</b> passará a valer o que foi contado.
                    <b> {resumo.divergentes}</b> têm diferença ({brl(resumo.valor)}). Itens não contados ficam como estão. Fica registrado quem contou e quem conciliou.
                </p>
            </Modal>

            <Modal isOpen={!!resultado} onClose={() => setResultado(null)} size="lg" title="Ajustes aplicados"
                footer={<div className="flex justify-end"><Button onClick={() => setResultado(null)}>Fechar</Button></div>}>
                {resultado?.length ? (
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead><tr><th>Produto</th><th>Sistema</th><th>Contado</th><th className="!text-right">Diferença</th><th className="!text-right">Valor</th></tr></thead>
                            <tbody>{resultado.map((a) => (
                                <tr key={a.productId}><td>{a.productName}</td><td>{a.antes}</td><td>{a.depois}</td>
                                    <td className={cn('text-right font-bold', a.diferenca < 0 ? 'text-rose-600' : 'text-emerald-700')}>{a.diferenca > 0 ? '+' : ''}{num(a.diferenca, a.diferenca % 1 ? 2 : 0)}</td>
                                    <td className="text-right">{brl(a.valor)}</td></tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <EmptyState title="Sem divergências" description="O estoque físico bateu com o sistema." icon={<IconCheck className="h-7 w-7" />} />}
            </Modal>
        </div>
    );
};

export default Inventory;
