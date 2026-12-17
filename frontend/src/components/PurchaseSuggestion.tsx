import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { EmptyState, Segmented, Spinner, StatCard, useDebounced } from './ui/Common';
import { IconDownload, IconPrint, IconAlert, IconCart, IconBox, IconTruck, IconSearch, IconChevronDown } from './ui/Icons';
import { Pagination, usePagination } from './ui/Pagination';
import { getPurchaseSuggestion, createPurchaseOrder } from '../lib/api';
import { useConfirm } from './ui/ConfirmProvider';
import { brl, dateBR, normalize } from '../lib/format';
import { printReport, downloadXLSX, htmlTable, escapeHtml } from '../lib/print';
import { cn } from './ui/cn';
import { RoteiroCompras } from './RoteiroCompras';
import { SolicitacoesNaLista } from './SolicitacoesNaLista';

type Visao = 'lista' | 'fornecedor';
type Filtro = 'precisa' | 'todos' | 'marcados';

/**
 * Lista de compras.
 *
 * Mostra o que chegou ao estoque mínimo, mas o administrador também pode BUSCAR qualquer
 * produto do catálogo e incluir na compra. A aba "Por fornecedor" lista, para cada
 * fornecedor, TODOS os produtos que ele já forneceu — com a última compra e quantas vezes —
 * e permite marcar direto dali.
 */
export const PurchaseSuggestion: React.FC = () => {
    const [dias, setDias] = useState(30);
    const [janela, setJanela] = useState(90);
    const [prazo, setPrazo] = useState(15);
    const [limite, setLimite] = useState(0);   // opcional: 0 = só entra quem tem mínimo próprio ou consumo
    const [dados, setDados] = useState<any>(null);
    const [carregando, setCarregando] = useState(true);
    const [visao, setVisao] = useState<Visao>('lista');
    const [filtro, setFiltro] = useState<Filtro>('precisa');
    const [busca, setBusca] = useState('');
    const [marcados, setMarcados] = useState<Set<string>>(new Set());
    const [quantidades, setQuantidades] = useState<Record<string, number>>({});
    const [escolha, setEscolha] = useState<Record<string, string>>({});
    const [abertos, setAbertos] = useState<Set<string>>(new Set());
    const q = useDebounced(normalize(busca), 200);
    const confirmar = useConfirm();
    const [gerando, setGerando] = useState(false);

    const carregar = () => {
        setCarregando(true);
        // todos=1: traz o catálogo inteiro, para a busca encontrar qualquer produto
        getPurchaseSuggestion({ dias, janela, limite, prazo, todos: true })
            .then((r: any) => {
                setDados(r);
                // nada vem marcado: com centenas de itens, quem compra escolhe o que entra
                setQuantidades(Object.fromEntries(r.linhas.map((l: any) => [l.productId, Math.max(1, l.sugerido)])));
                setEscolha(Object.fromEntries(r.linhas.map((l: any) => [l.productId, l.fornecedores?.[0]?.supplierId || ''])));
            })
            .catch((e: any) => toast.error(e.message))
            .finally(() => setCarregando(false));
    };
    useEffect(() => { carregar(); }, []); // eslint-disable-line

    const porId = useMemo(() => new Map<string, any>((dados?.linhas || []).map((l: any) => [l.productId, l])), [dados]);
    const qtd = (l: any) => quantidades[l.productId] ?? Math.max(1, l.sugerido);
    const precoDe = (l: any) => {
        const f = (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId]);
        return f ? f.ultimoPreco : l.precoReferencia;
    };
    const nomeFornecedor = (l: any) => (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId])?.nome || '';

    const selecionadas = useMemo(() => (dados?.linhas || []).filter((l: any) => marcados.has(l.productId)), [dados, marcados]);
    const totalSelecionado = useMemo(
        () => selecionadas.reduce((s: number, l: any) => s + qtd(l) * precoDe(l), 0),
        [selecionadas, quantidades, escolha], // eslint-disable-line
    );

    /** Lista visível: filtro + busca por nome, categoria, descrição ou código de barras. */
    const visiveis = useMemo(() => {
        let base = dados?.linhas || [];
        if (filtro === 'precisa') base = base.filter((l: any) => l.precisaRepor || marcados.has(l.productId));
        else if (filtro === 'marcados') base = base.filter((l: any) => marcados.has(l.productId));
        if (!q) return base;
        return base.filter((l: any) => normalize(`${l.name} ${l.category} ${l.description || ''} ${(l.aliases || []).join(' ')} ${l.barcode || ''}`).includes(q));
    }, [dados, filtro, q, marcados]);
    const pg = usePagination(visiveis, 25, `${filtro}|${q}`);

    /** Todos os fornecedores com os produtos que já forneceram (venham ou não da lista). */
    const fornecedores = useMemo(() => {
        const lista = (dados?.fornecedores || []).map((g: any) => ({
            ...g,
            itens: g.itens.filter((i: any) => !q || normalize(`${i.nome}`).includes(q)),
        }));
        return q ? lista.filter((g: any) => g.itens.length || normalize(g.nome).includes(q)) : lista;
    }, [dados, q]);

    const alternar = (id: string) => setMarcados((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const marcarVarios = (ids: string[], ligar: boolean) => setMarcados((p) => {
        const n = new Set(p); ids.forEach((id) => (ligar ? n.add(id) : n.delete(id))); return n;
    });
    const alternarGrupo = (id: string) => setAbertos((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

    /** Compra agrupada pelo fornecedor escolhido em cada item marcado. */
    const compraPorFornecedor = useMemo(() => {
        const mapa = new Map<string, { supplierId: string; nome: string; itens: any[]; total: number }>();
        for (const l of selecionadas) {
            const fid = escolha[l.productId] || '';
            const f = (l.fornecedores || []).find((x: any) => x.supplierId === fid);
            const chave = fid || 'sem';
            const nome = f?.nome || 'Sem compra anterior — cotar';
            if (!mapa.has(chave)) mapa.set(chave, { supplierId: chave, nome, itens: [], total: 0 });
            const g = mapa.get(chave)!;
            g.itens.push(l);
            g.total += qtd(l) * precoDe(l);
        }
        return [...mapa.values()].sort((a, b) => (a.supplierId === 'sem' ? 1 : b.supplierId === 'sem' ? -1 : b.total - a.total));
    }, [selecionadas, escolha, quantidades]); // eslint-disable-line

    const cabecalho = ['Produto', 'Categoria', 'Unidade', 'Disponível', 'Estoque mínimo', 'Estoque ideal', 'Consumo no período', 'Dura (dias)', 'Comprar', 'Preço ref.', 'Valor', 'Fornecedor'];
    const exportarExcel = () => {
        if (!selecionadas.length) { toast.error('Marque ao menos um item.'); return; }
        downloadXLSX('lista_de_compras', cabecalho,
            selecionadas.map((l: any) => [l.name, l.category, l.unit, l.disponivel, l.estoqueMinimo, l.estoqueIdeal,
                l.consumoNoPeriodo, l.diasRestantes ?? '', qtd(l), precoDe(l), Math.round(qtd(l) * precoDe(l) * 100) / 100, nomeFornecedor(l)]),
            ['', '', '', '', '', '', '', '', '', 'TOTAL', Math.round(totalSelecionado * 100) / 100, ''],
            `Lista de compras — ${selecionadas.length} item(ns)`);
    };

    /** Um rascunho de pedido de compra por fornecedor escolhido; itens sem fornecedor ficam para cotar. */
    const gerarPedidos = async () => {
        if (!selecionadas.length) { toast.error('Marque ao menos um item.'); return; }
        const grupos = compraPorFornecedor.filter((g) => g.supplierId !== 'sem');
        const semForn = compraPorFornecedor.find((g) => g.supplierId === 'sem');
        if (!grupos.length) { toast.error('Nenhum item marcado tem fornecedor. Itens nunca comprados precisam de cotação antes.'); return; }
        const ok = await confirmar({
            title: 'Gerar pedidos de compra', confirmLabel: 'Gerar rascunhos', danger: false,
            message: <>Serão criados <b>{grupos.length} rascunho(s)</b>, um por fornecedor: {grupos.map((g) => `${g.nome} (${g.itens.length})`).join(', ')}.
                {semForn ? <> <b>{semForn.itens.length} item(ns) sem fornecedor</b> ficam de fora, para cotar.</> : null}</>,
        });
        if (!ok) return;
        setGerando(true);
        try {
            for (const g of grupos) {
                await createPurchaseOrder({
                    supplierId: g.supplierId,
                    items: g.itens.filter((l: any) => qtd(l) > 0).map((l: any) => ({ productId: l.productId, quantity: qtd(l), price: precoDe(l) })),
                });
            }
            toast.success(`${grupos.length} rascunho(s) criado(s). Veja em Almoxarifado › Pedidos de compra.`);
            setMarcados(new Set());
        } catch (e: any) { toast.error(e.message); } finally { setGerando(false); }
    };

    const imprimir = () => {
        if (!selecionadas.length) { toast.error('Marque ao menos um item.'); return; }
        if (visao === 'lista') {
            printReport('Lista de compras', `${selecionadas.length} item(ns) · total ${brl(totalSelecionado)}`,
                ['Produto', 'Unid.', 'Disponível', 'Mínimo', 'Ideal', 'Comprar', 'Preço ref.', 'Valor', 'Fornecedor'],
                selecionadas.map((l: any) => [l.name, l.unit, l.disponivel, l.estoqueMinimo, l.estoqueIdeal, qtd(l), brl(precoDe(l)), brl(qtd(l) * precoDe(l)), nomeFornecedor(l) || '—']),
                { align: ['l', 'c', 'r', 'r', 'r', 'r', 'r', 'r', 'l'], landscape: true, footer: ['', '', '', '', '', '', 'TOTAL', brl(totalSelecionado), ''] });
            return;
        }
        const blocos = compraPorFornecedor.map((g) => `<h2 style="margin:16px 0 4px">${escapeHtml(g.nome)} <span style="font-weight:normal;color:#6b7280">· ${g.itens.length} item(ns) · ${brl(g.total)}</span></h2>`
            + htmlTable(['Produto', 'Unid.', 'Comprar', 'Último preço', 'Valor', 'Última compra'],
                g.itens.map((l: any) => {
                    const f = (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId]);
                    return [l.name, l.unit, qtd(l), f ? brl(f.ultimoPreco) : '—', brl(qtd(l) * precoDe(l)), f ? dateBR(f.ultimaCompra, { timeZone: 'UTC' }) : '—'];
                }), { align: ['l', 'c', 'r', 'r', 'r', 'c'] })).join('');
        printReport('Compras por fornecedor', `${selecionadas.length} item(ns) em ${compraPorFornecedor.length} fornecedor(es) · total ${brl(totalSelecionado)}`,
            [], [], { before: blocos, landscape: false });
    };

    if (carregando && !dados) return <Spinner label="Calculando..." />;
    if (!dados) return null;
    const idsVisiveis = visiveis.map((l: any) => l.productId);
    const todosVisiveisMarcados = idsVisiveis.length > 0 && idsVisiveis.every((id: string) => marcados.has(id));

    return (
        <div className="space-y-5">
            <Card className="p-4 space-y-3">
                <p className="text-sm text-gray-600">
                    Entram na lista os produtos com <b>estoque mínimo cadastrado</b> que chegaram nele e os que <b>vão acabar antes da compra chegar</b> (consumo × prazo de reposição).
                    Produto sem mínimo e sem consumo no período não entra{dados?.semMovimento ? ` (${dados.semMovimento} item(ns) assim ficam de fora)` : ''}.
                    Use a <b>busca</b> para incluir qualquer outro produto na compra.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <Input label="Prazo de reposição (dias)" type="number" min="1" max="180" value={prazo} onChange={(e) => setPrazo(Number(e.target.value) || 15)}
                        hint="Quanto a compra demora a chegar" />
                    <Input label="Cobrir quantos dias" type="number" min="1" max="365" value={dias} onChange={(e) => setDias(Number(e.target.value) || 30)}
                        hint="Só para itens sem estoque ideal" />
                    <Input label="Consumo dos últimos (dias)" type="number" min="7" max="365" value={janela} onChange={(e) => setJanela(Number(e.target.value) || 90)} />
                    <Input label="Mínimo geral (opcional)" type="number" min="0" value={limite} onChange={(e) => setLimite(Number(e.target.value) || 0)}
                        hint="0 = desligado (recomendado)" />
                    <Button onClick={carregar} loading={carregando}>Calcular</Button>
                </div>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard title="Itens marcados" value={`${selecionadas.length}`} description={`${dados.totalPrecisando} a repor · ${dados.totalItens} no catálogo`} icon={<IconCart />} tone="amber" />
                <StatCard title="Urgentes" value={dados.linhas.filter((l: any) => l.urgente).length} description="Zerados ou acabam em menos de 7 dias" icon={<IconAlert />} tone="rose" />
                <StatCard title="Valor da compra" value={brl(totalSelecionado)} description={`${compraPorFornecedor.length} fornecedor(es)`} icon={<IconBox />} tone="emerald" />
            </div>

            <SolicitacoesNaLista linhas={dados.linhas} marcados={marcados}
                onIncluir={(productId, quantidade) => { setMarcados((p) => new Set(p).add(productId)); setQuantidades((q) => ({ ...q, [productId]: quantidade })); setFiltro('marcados'); }} />

            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <Card>
                <CardHeader title="O que comprar"
                    subtitle={dados.semFornecedor?.length ? `${dados.semFornecedor.length} item(ns) nunca foram comprados — precisam de cotação nova` : undefined}
                    actions={<>
                        <Segmented value={visao} onChange={setVisao} options={[{ value: 'lista', label: 'Lista' }, { value: 'fornecedor', label: 'Por fornecedor' }]} />
                        <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={exportarExcel}>Excel</Button>
                        <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={imprimir}>PDF</Button>
                        <Button size="sm" icon={<IconCart className="h-4 w-4" />} loading={gerando} onClick={gerarPedidos}>Gerar pedidos de compra</Button>
                    </>} />

                <div className="flex flex-col lg:flex-row lg:items-center gap-3 border-b border-gray-100 p-4">
                    <Input containerClassName="flex-1" icon={<IconSearch />} value={busca} onChange={(e) => setBusca(e.target.value)}
                        placeholder={visao === 'lista' ? 'Buscar produto por nome, categoria ou código de barras...' : 'Buscar fornecedor ou produto...'} />
                    {visao === 'lista' && (
                        <>
                            <Segmented value={filtro} onChange={setFiltro} className="overflow-x-auto" options={[
                                { value: 'precisa', label: `A repor (${dados.totalPrecisando})` },
                                { value: 'todos', label: `Todos (${dados.totalItens})` },
                                { value: 'marcados', label: `Marcados (${selecionadas.length})` },
                            ]} />
                            {selecionadas.length > 0 && <Button size="sm" variant="ghost" onClick={() => setMarcados(new Set())}>Limpar seleção</Button>}
                        </>
                    )}
                </div>

                {visao === 'lista' ? (
                    !visiveis.length ? (
                        <EmptyState title={q ? 'Nenhum produto encontrado' : 'Nada para comprar agora'}
                            description={q ? 'Tente outro termo, ou use o filtro "Todos".' : 'Nenhum produto precisa de reposição agora. Use a busca para incluir algum assim mesmo.'} />
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="table-base [&_td]:!px-2.5 [&_th]:!px-2.5" data-testid="tabela-lista-compras">
                                    <thead>
                                        <tr>
                                            <th className="w-8">
                                                <input type="checkbox" aria-label="Marcar os itens desta página" className="h-4 w-4 accent-primary-600"
                                                    checked={todosVisiveisMarcados} onChange={(e) => marcarVarios(pg.pageItems.map((l: any) => l.productId), e.target.checked)} />
                                            </th>
                                            <th>Produto</th><th className="!text-right">Disponível</th><th className="!text-right">Mín. / ideal</th>
                                            <th className="!text-right">Comprar</th><th>Comprar de</th><th className="!text-right">Valor</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pg.pageItems.map((l: any) => (
                                            <tr key={l.productId} className={cn(l.urgente && 'bg-rose-50/60', marcados.has(l.productId) && 'bg-primary-50/70')}>
                                                <td><input type="checkbox" aria-label={`Comprar ${l.name}`} className="h-4 w-4 accent-primary-600"
                                                    checked={marcados.has(l.productId)} onChange={() => alternar(l.productId)} /></td>
                                                <td>
                                                    <div className="flex items-center gap-2">
                                                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-gray-200 bg-white">{l.thumbUrl && <img src={l.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />}</div>
                                                        <div className="min-w-[12rem] max-w-[22rem]">
                                                            <p className="font-semibold text-gray-900 break-words [overflow-wrap:anywhere]">
                                                                {l.name} {l.urgente && <Badge variant="danger">Urgente</Badge>}
                                                                {!l.precisaRepor && <Badge variant="secondary">acima do mínimo</Badge>}
                                                            </p>
                                                            <p className="text-xs text-gray-500">{l.category} · {l.consumoNoPeriodo} em {janela}d ({l.consumoDiario}/dia)</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="text-right whitespace-nowrap">{l.disponivel} <span className="text-xs text-gray-500">{l.unit}</span>
                                                    <span className="block text-[11px] text-gray-500">{l.diasRestantes == null ? 'sem consumo' : `dura ${l.diasRestantes} d`}</span></td>
                                                <td className="text-right whitespace-nowrap">{l.estoqueMinimo} <span className="text-gray-400">/</span> {l.estoqueIdeal}
                                                    {(!l.minimoProprio || !l.idealProprio) && <span className="block text-[11px] text-gray-500">{!l.minimoProprio ? (l.motivo === 'consumo' ? 'automático' : l.motivo === 'geral' ? 'geral' : 'sem base') : 'calculado'}</span>}</td>
                                                <td className="text-right">
                                                    <input type="number" min="0" aria-label={`Quantidade de ${l.name}`} className="field !w-20 !py-1 text-right font-bold"
                                                        value={qtd(l)} onChange={(e) => setQuantidades({ ...quantidades, [l.productId]: Math.max(0, Number(e.target.value) || 0) })} />
                                                </td>
                                                <td>
                                                    {l.fornecedores?.length ? (
                                                        <select className="field !w-44 !py-1 text-xs" aria-label={`Fornecedor de ${l.name}`} title={(l.fornecedores.find((f: any) => f.supplierId === (escolha[l.productId] || l.fornecedores[0]?.supplierId))?.nome) || undefined}
                                                            value={escolha[l.productId] || ''} onChange={(e) => setEscolha({ ...escolha, [l.productId]: e.target.value })}>
                                                            {l.fornecedores.map((f: any) => (
                                                                <option key={f.supplierId} value={f.supplierId}>{f.nome} — {brl(f.ultimoPreco)} ({f.compras}×)</option>
                                                            ))}
                                                        </select>
                                                    ) : <span className="text-xs font-semibold text-amber-700">cotar</span>}
                                                </td>
                                                <td className="text-right whitespace-nowrap">{brl(qtd(l) * precoDe(l))}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="border-t border-gray-100 px-4">
                                <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} />
                            </div>
                        </>
                    )
                ) : (
                    <div className="space-y-3 p-4">
                        {selecionadas.length > 0 && (
                            <div className="rounded-xl border border-primary-200 bg-primary-50 p-3 text-sm text-primary-900">
                                <b>Compra atual:</b> {selecionadas.length} item(ns) · {brl(totalSelecionado)} em {compraPorFornecedor.length} fornecedor(es).
                                O PDF sai com uma cotação por fornecedor.
                            </div>
                        )}
                        {!fornecedores.length ? <EmptyState title="Nenhum fornecedor" description="Nenhuma nota fiscal lançada ainda." /> : fornecedores.map((g: any) => {
                            const aberto = abertos.has(g.supplierId) || !!q;
                            const idsDoGrupo = g.itens.map((i: any) => i.productId);
                            const marcadosNoGrupo = idsDoGrupo.filter((id: string) => marcados.has(id)).length;
                            const totalDoGrupo = g.itens.filter((i: any) => marcados.has(i.productId))
                                .reduce((s: number, i: any) => { const l = porId.get(i.productId); return s + (l ? qtd(l) * precoDe(l) : 0); }, 0);
                            return (
                                <div key={g.supplierId} className="rounded-2xl border border-gray-200">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
                                        <button type="button" onClick={() => alternarGrupo(g.supplierId)} className="flex min-w-0 items-center gap-2 text-left">
                                            <IconChevronDown className={cn('h-4 w-4 shrink-0 text-gray-500 transition-transform', aberto && 'rotate-180')} />
                                            <IconTruck className="h-4 w-4 shrink-0 text-gray-500" />
                                            <span className="font-bold text-gray-900 break-words">{g.nome}</span>
                                            <Badge variant="secondary">{g.itens.length} produto(s)</Badge>
                                            {marcadosNoGrupo > 0 && <Badge variant="info">{marcadosNoGrupo} marcado(s)</Badge>}
                                        </button>
                                        <div className="flex items-center gap-2">
                                            {totalDoGrupo > 0 && <span className="font-black text-primary-700">{brl(totalDoGrupo)}</span>}
                                            <Button size="sm" variant="outline" onClick={() => marcarVarios(idsDoGrupo, marcadosNoGrupo < idsDoGrupo.length)}>
                                                {marcadosNoGrupo < idsDoGrupo.length ? 'Marcar todos' : 'Desmarcar'}
                                            </Button>
                                        </div>
                                    </div>
                                    {aberto && (
                                        <div className="overflow-x-auto">
                                            <table className="table-base">
                                                <thead><tr>
                                                    <th className="w-8"></th><th>Produto</th><th className="!text-right">Em estoque</th><th className="!text-right">Já comprado</th>
                                                    <th>Última compra</th><th className="!text-right">Último preço</th><th className="!text-right">Comprar</th><th className="!text-right">Valor</th>
                                                </tr></thead>
                                                <tbody>
                                                    {g.itens.map((i: any) => {
                                                        const l = porId.get(i.productId);
                                                        const marcado = marcados.has(i.productId);
                                                        return (
                                                            <tr key={i.productId} className={cn(marcado && 'bg-primary-50/70')}>
                                                                <td><input type="checkbox" aria-label={`Comprar ${i.nome} de ${g.nome}`} className="h-4 w-4 accent-primary-600"
                                                                    checked={marcado} onChange={() => { alternar(i.productId); setEscolha((e) => ({ ...e, [i.productId]: g.supplierId })); }} /></td>
                                                                <td>
                                                                    <p className="font-semibold text-gray-900 break-words">
                                                                        {i.nome} {i.precisaRepor && <Badge variant="warning">a repor</Badge>}
                                                                    </p>
                                                                    <p className="text-xs text-gray-500">{l?.category}</p>
                                                                </td>
                                                                <td className="text-right whitespace-nowrap">{i.disponivel} <span className="text-xs text-gray-500">{i.unidade}</span></td>
                                                                <td className="text-right whitespace-nowrap">{i.quantidadeComprada} <span className="text-xs text-gray-500">em {i.compras} compra(s)</span></td>
                                                                <td className="whitespace-nowrap text-sm">{dateBR(i.ultimaCompra, { timeZone: 'UTC' })}</td>
                                                                <td className="text-right">{brl(i.preco)}</td>
                                                                <td className="text-right">
                                                                    {marcado && l ? (
                                                                        <input type="number" min="0" aria-label={`Quantidade de ${i.nome}`} className="field !w-20 !py-1 text-right font-bold"
                                                                            value={qtd(l)} onChange={(e) => setQuantidades({ ...quantidades, [i.productId]: Math.max(0, Number(e.target.value) || 0) })} />
                                                                    ) : <span className="text-xs text-gray-400">{i.sugerido || '—'}</span>}
                                                                </td>
                                                                <td className="text-right whitespace-nowrap">{marcado && l ? brl(qtd(l) * precoDe(l)) : '—'}</td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>
            <aside className="xl:sticky xl:top-20">
                <RoteiroCompras origem={dados.origemCompras || ''} locais={dados.locais || {}}
                    grupos={compraPorFornecedor.map((g) => ({ supplierId: g.supplierId, nome: g.nome, itens: g.itens.length, total: g.total }))} />
            </aside>
            </div>
        </div>
    );
};
