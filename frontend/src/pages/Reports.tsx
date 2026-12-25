import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PurchaseSuggestion } from '../components/PurchaseSuggestion';
import { IndicatorsPanel } from '../components/IndicatorsPanel';
import { PatrimonyAnalysis } from '../components/PatrimonyAnalysis';
import { PageHeader, Segmented, Spinner, EmptyState, StatCard } from '../components/ui/Common';
import { IconChart, IconChevronLeft, IconChevronRight, IconDownload, IconPrint, IconArrowDown, IconArrowUp, IconBox, IconClipboard, IconAlert } from '../components/ui/Icons';
import { getStockMovementReport, StockMovementReport, apiFetch } from '../lib/api';
import { PeriodType, periodRange, periodLabel, shiftPeriod, toInputDate, toInputMonth, fromInputDate } from '../lib/dates';
import { unitFor } from '../lib/units';
import { brl, num, dateBR, shortId, refId, refName, plural } from '../lib/format';
import { ConsumoSetoresPainel } from '../components/ConsumoSetoresPainel';
import { printReport, downloadCSV, downloadXLSX, htmlTable, escapeHtml, csvNum } from '../lib/print';

/** Atalhos de período: preenchem as datas com um clique. */
const AtalhosPeriodo: React.FC<{ aoEscolher: (inicio: string, fim: string) => void }> = ({ aoEscolher }) => {
    const hoje = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const opcoes: [string, Date, Date][] = [
        ['Este mês', new Date(hoje.getFullYear(), hoje.getMonth(), 1), hoje],
        ['Mês passado', new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), new Date(hoje.getFullYear(), hoje.getMonth(), 0)],
        ['Últimos 3 meses', new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1), hoje],
        ['Este ano', new Date(hoje.getFullYear(), 0, 1), hoje],
        ['Ano passado', new Date(hoje.getFullYear() - 1, 0, 1), new Date(hoje.getFullYear() - 1, 11, 31)],
    ];
    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">Período rápido:</span>
            {opcoes.map(([rotulo, a, b]) => (
                <button key={rotulo} type="button" onClick={() => aoEscolher(iso(a), iso(b))}
                    className="rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:border-primary-400 hover:text-primary-700">{rotulo}</button>
            ))}
        </div>
    );
};

type Tab = 'movement' | 'accounting' | 'kardex' | 'sectors' | 'patrimony' | 'compras' | 'indicadores' | 'patrimonio_analise';
type MovementView = 'exits' | 'top-exits' | 'top-replenished';

const fmtQty = (n: number) => num(n, Number.isInteger(n) ? 0 : 2);
/** Documento do movimento: pedido (número), nota de uso e consumo (NF 123) ou contagem. */
const docDe = (e: any) => (e.kind === 'consumo' ? e.documento : e.movement === 'adjust' ? `INV ${shortId(e.orderId)}` : e.orderNumber ? `#${e.orderNumber}` : `#${shortId(e.orderId)}`);
/** Todos os dias do período (dias sem movimento aparecem zerados, em vez de sumirem do gráfico) */
const daysBetween = (start: Date, end: Date) => {
    const out: string[] = [];
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    while (d <= last && out.length < 62) {
        out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
        d.setDate(d.getDate() + 1);
    }
    return out;
};
const DAILY_SERIES = [
    { key: 'exits', label: 'Saídas', color: 'bg-primary-500' },
    { key: 'returns', label: 'Devoluções', color: 'bg-sky-500' },
    { key: 'entries', label: 'Reposições', color: 'bg-emerald-500' },
] as const;

/* ════════════════════ Movimentação semanal / mensal (servidor) ════════════════════ */
const MovementReport: React.FC = () => {
    const [type, setType] = useState<PeriodType>('week');
    const [ref, setRef] = useState(new Date());
    const [view, setView] = useState<MovementView>('exits');
    const [data, setData] = useState<StockMovementReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [filtros, setFiltros] = useState<{ sector: string; category: string; supplier: string }>({ sector: '', category: '', supplier: '' });
    const { sectors: setoresLista, categories: categoriasLista, suppliers: fornecedoresLista } = useData();
    const range = useMemo(() => periodRange(type, ref), [type, ref]);
    const label = periodLabel(type, ref);
    const descricaoFiltros = [
        filtros.sector && `setor: ${setoresLista.find((x) => x.id === filtros.sector)?.name}`,
        filtros.category && `categoria: ${categoriasLista.find((x) => x.id === filtros.category)?.name}`,
        filtros.supplier && `fornecedor: ${fornecedoresLista.find((x) => x.id === filtros.supplier)?.name}`,
    ].filter(Boolean).join(' · ');

    const load = useCallback(async () => {
        setLoading(true);
        try { setData(await getStockMovementReport(range.start, range.end, filtros)); }
        catch (e: any) { toast.error(e.message); setData(null); }
        finally { setLoading(false); }
    }, [range, filtros]);
    useEffect(() => { load(); }, [load]);

    // Saídas e devoluções na mesma lista (devolução aparece em verde, com quantidade negativa)
    const movementRows = useMemo(() => {
        if (!data) return [] as any[];
        const rows = [
            ...data.exits.map((e: any) => ({ ...e, movement: 'exit' })),
            ...(data.returns || []).map((r) => ({ ...r, movement: 'return' })),
            ...(data.adjustments || []).map((a: any) => ({
                ...a, movement: 'adjust', orderId: a.countId, sectorName: 'Inventário', requesterName: a.countName,
                unitLabel: a.unit, packQuantity: a.quantity, reason: `Sistema ${a.expected} → contado ${a.counted}`,
            })),
        ];
        return rows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [data]);
    const netValue = data ? (data.totals.exitValue - (data.totals.returnValue || 0)) : 0;

    const subtitle = `${type === 'week' ? 'Relatório semanal' : 'Relatório mensal'} — ${label} (${dateBR(range.start)} a ${dateBR(range.end)})${descricaoFiltros ? ` · ${descricaoFiltros}` : ''}`;
    const maxDaily = Math.max(1, ...(data?.daily || []).map((d: any) => Math.max(d.exits, d.entries, d.returns || 0)));
    const dailyFull = useMemo(() => {
        const byDate = new Map((data?.daily || []).map((d: any) => [d.date, d]));
        return daysBetween(range.start, range.end).map((date) => byDate.get(date) || { date, exits: 0, entries: 0, returns: 0 });
    }, [data, range]);

    const exportRows = () => {
        if (!data) return null;
        if (view === 'exits') {
            const sign = (e: any) => (e.movement === 'return' ? -1 : 1);
            const unitCost = (e: any) => (e.unitType === 'fraction' ? e.unitCost / (e.unitsPerPack || 1) : e.unitCost);
            return {
                title: 'Saídas e devoluções de produtos',
                headers: ['Data', 'Movimento', 'Documento', 'Setor', 'Solicitante / motivo', 'Produto', 'Qtd.', 'Unidade', 'Custo unit.', 'Total R$'],
                align: ['l', 'l', 'l', 'l', 'l', 'l', 'r', 'c', 'r', 'r'],
                rows: movementRows.map((e: any) => [dateBR(e.date), e.movement === 'return' ? 'DEVOLUÇÃO' : e.movement === 'adjust' ? 'AJUSTE INVENT.' : e.kind === 'consumo' ? 'CONSUMO DIRETO' : 'Saída', docDe(e), e.sectorName, e.movement === 'return' ? (e.reason || '-') : e.requesterName, e.productName,
                    sign(e) * e.quantity, e.unitLabel || e.unit, brl(unitCost(e), 4), brl(sign(e) * e.totalValue)]),
                csv: movementRows.map((e: any) => [dateBR(e.date), e.movement === 'return' ? 'Devolução' : e.movement === 'adjust' ? 'Ajuste de inventário' : e.kind === 'consumo' ? 'Consumo direto' : 'Saída', e.kind === 'consumo' ? e.documento : shortId(e.orderId), e.sectorName, e.movement === 'return' ? (e.reason || '') : e.requesterName, e.productName,
                    sign(e) * e.quantity, e.unitLabel || e.unit, csvNum(unitCost(e), 4), csvNum(sign(e) * e.totalValue)]),
                footer: ['', '', '', '', '', 'TOTAL LÍQUIDO', '', '', '', brl(netValue)],
                csvFooter: ['', '', '', '', '', 'TOTAL LÍQUIDO', '', '', '', csvNum(netValue)],
            };
        }
        if (view === 'top-exits') return {
            title: 'Produtos com mais saída (líquida de devoluções)',
            headers: ['#', 'Produto', 'Saída', 'Devolvido', 'Saída líquida', 'Unidade', 'Pedidos', 'Maior consumidor', 'Estoque atual', 'Valor líquido R$'],
            align: ['c', 'l', 'r', 'r', 'r', 'c', 'r', 'l', 'r', 'r'],
            rows: data.topExits.map((t: any, i) => [i + 1, t.productName, fmtQty(t.grossQuantity ?? t.totalQuantity), t.returnedQuantity ? fmtQty(t.returnedQuantity) : '-', fmtQty(t.totalQuantity), t.unit, t.ordersCount, t.topSector,
                `${t.currentStock}${t.looseQuantity ? ` + ${t.looseQuantity} ${t.fractionUnit}` : ''}`, brl(t.totalValue)]),
            csv: data.topExits.map((t: any, i) => [i + 1, t.productName, csvNum(t.grossQuantity ?? t.totalQuantity, 3), csvNum(t.returnedQuantity || 0, 3), csvNum(t.totalQuantity, 3), t.unit, t.ordersCount, t.topSector, t.currentStock, csvNum(t.totalValue)]),
            footer: ['', 'TOTAL', fmtQty(data.totals.exitQuantity), fmtQty(data.totals.returnQuantity || 0), fmtQty(data.totals.exitQuantity - (data.totals.returnQuantity || 0)), '', data.totals.exitOrders, '', '', brl(netValue)],
            csvFooter: ['', 'TOTAL', csvNum(data.totals.exitQuantity, 3), csvNum(data.totals.returnQuantity || 0, 3), csvNum(data.totals.exitQuantity - (data.totals.returnQuantity || 0), 3), '', data.totals.exitOrders, '', '', csvNum(netValue)],
        };
        return {
            title: 'Produtos que mais sofreram reposição',
            headers: ['#', 'Produto', 'Qtd. reposta', 'Unidade', 'Reposições', 'Notas fiscais', 'Fornecedores', 'Preço médio', 'Última entrada', 'Estoque atual', 'Valor R$'],
            align: ['c', 'l', 'r', 'c', 'r', 'l', 'l', 'r', 'c', 'r', 'r'],
            rows: data.topReplenished.map((t, i) => [i + 1, t.productName, fmtQty(t.totalQuantity), t.unit, t.replenishments, t.invoices.join(', '), t.suppliers.join(', '), brl(t.averagePrice, 4), dateBR(t.lastEntry), t.currentStock, brl(t.totalValue)]),
            csv: data.topReplenished.map((t, i) => [i + 1, t.productName, t.totalQuantity, t.unit, t.replenishments, t.invoices.join(', '), t.suppliers.join(', '), csvNum(t.averagePrice, 4), dateBR(t.lastEntry), t.currentStock, csvNum(t.totalValue)]),
            footer: ['', 'TOTAL', fmtQty(data.totals.entryQuantity), '', '', `${data.totals.entryDocuments} NF`, '', '', '', '', brl(data.totals.entryValue)],
            csvFooter: ['', 'TOTAL', data.totals.entryQuantity, '', '', data.totals.entryDocuments, '', '', '', '', csvNum(data.totals.entryValue)],
        };
    };

    const doPdf = () => {
        const r = exportRows(); if (!r || !data) return;
        const t = data.totals;
        const kpis = `<div class="kpis"><div class="kpi"><small>Itens retirados (equiv.)</small><strong>${fmtQty(t.exitQuantity)}</strong></div>
          <div class="kpi"><small>Pedidos atendidos</small><strong>${t.exitOrders}${t.exitDirect ? ` + ${t.exitDirect} NF consumo direto` : ''}</strong></div><div class="kpi"><small>Valor das saídas</small><strong>${brl(t.exitValue)}</strong></div>
          <div class="kpi"><small>Devoluções</small><strong>${fmtQty(t.returnQuantity || 0)} (${brl(t.returnValue || 0)})</strong></div>
          ${t.adjustmentCount ? `<div class="kpi"><small>Ajustes de inventário</small><strong>${fmtQty(t.adjustmentQuantity || 0)} (${brl(t.adjustmentValue || 0)})</strong></div>` : ''}
          <div class="kpi"><small>Itens repostos</small><strong>${fmtQty(t.entryQuantity)}</strong></div><div class="kpi"><small>Valor das reposições</small><strong>${brl(t.entryValue)}</strong></div></div>`;
        printReport(r.title, subtitle, r.headers, r.rows, { align: r.align, footer: r.footer, before: kpis });
    };
    const doCsv = async () => {
        const r = exportRows(); if (!r) return;
        const slug = `${view}_${type === 'week' ? 'semanal' : 'mensal'}_${toInputDate(range.start)}`;
        // números do CSV vêm com vírgula decimal: converte para número de verdade no Excel
        const paraNumero = (v: any) => (typeof v === 'string' && /^-?[\d.]+,\d+$|^-?\d+$/.test(v) ? Number(v.replace(/\./g, '').replace(',', '.')) : v);
        await downloadXLSX(slug, r.headers, r.csv.map((l: any[]) => l.map(paraNumero)), r.csvFooter?.map(paraNumero), `${r.title} — ${label}${descricaoFiltros ? ` · ${descricaoFiltros}` : ''}`);
    };

    return (
        <div className="space-y-5">
            <Card className="p-4">
                <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                    <Segmented value={type} onChange={(v) => setType(v)} options={[{ value: 'week', label: 'Semanal' }, { value: 'month', label: 'Mensal' }]} />
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setRef(shiftPeriod(type, ref, -1))} aria-label="Período anterior"><IconChevronLeft className="h-4 w-4" /></Button>
                        {type === 'week'
                            ? <input type="date" className="field w-44" aria-label="Dia de referência da semana" value={toInputDate(ref)} onChange={(e) => e.target.value && setRef(fromInputDate(e.target.value))} />
                            : <input type="month" className="field w-44" aria-label="Mês de referência" value={toInputMonth(ref)} onChange={(e) => e.target.value && setRef(fromInputDate(`${e.target.value}-01`))} />}
                        <Button variant="outline" size="sm" onClick={() => setRef(shiftPeriod(type, ref, 1))} aria-label="Próximo período"><IconChevronRight className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => setRef(new Date())}>Atual</Button>
                    </div>
                    <p className="text-sm font-bold text-gray-800 xl:ml-2">{label}</p>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <SearchSelect value={filtros.sector} onChange={(v) => setFiltros({ ...filtros, sector: v })} clearLabel="Todos os setores" placeholder="Todos os setores"
                        options={setoresLista.map((x) => ({ value: x.id, label: x.name }))} searchPlaceholder="Buscar setor..." />
                    <SearchSelect value={filtros.category} onChange={(v) => setFiltros({ ...filtros, category: v })} clearLabel="Todas as categorias" placeholder="Todas as categorias"
                        options={categoriasLista.map((x) => ({ value: x.id, label: x.name }))} searchPlaceholder="Buscar categoria..." />
                    <SearchSelect value={filtros.supplier} onChange={(v) => setFiltros({ ...filtros, supplier: v })} clearLabel="Todos os fornecedores" placeholder="Todos os fornecedores (reposições)"
                        options={fornecedoresLista.map((x) => ({ value: x.id, label: x.tradeName || x.name, description: x.tradeName ? x.name : undefined }))} searchPlaceholder="Buscar fornecedor..." />
                    <div className="flex gap-2 xl:ml-auto">
                        <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={doCsv} disabled={!data || loading}>Excel</Button>
                        <Button icon={<IconPrint className="h-4 w-4" />} onClick={doPdf} disabled={!data || loading}>PDF / Imprimir</Button>
                    </div>
                </div>
            </Card>

            {loading && !data ? <Spinner label="Processando relatório no servidor..." /> : data && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <StatCard title="Saídas (equiv.)" value={fmtQty(data.totals.exitQuantity)} description={`${data.totals.exitOrders} pedido(s)${data.totals.exitDirect ? ` + ${data.totals.exitDirect} NF de consumo direto` : ''} · ${data.totals.exitProducts} produto(s)`} icon={<IconArrowDown />} tone="rose" />
                        <StatCard title="Devoluções" value={fmtQty(data.totals.returnQuantity || 0)} description={`${data.totals.returnCount || 0} lançamento(s) · ${brl(data.totals.returnValue || 0)} · líquido ${brl(netValue)}`} icon={<IconClipboard />} tone="sky" />
                        <StatCard title="Reposições" value={fmtQty(data.totals.entryQuantity)} description={`${data.totals.entryDocuments} nota(s) fiscal(is)`} icon={<IconArrowUp />} tone="emerald" />
                        <StatCard title="Valor reposto" value={brl(data.totals.entryValue)} description={`${data.totals.entryProducts} produto(s)`} icon={<IconBox />} tone="sky" />
                        {!!data.totals.adjustmentCount && (
                            <StatCard title="Ajustes de inventário" value={fmtQty(data.totals.adjustmentQuantity || 0)}
                                description={`${plural(data.totals.adjustmentCount, 'item', 'itens')} · impacto ${brl(data.totals.adjustmentValue || 0)}${data.totals.adjustmentLoss ? ` · perdas ${brl(data.totals.adjustmentLoss)}` : ''}`}
                                icon={<IconAlert />} tone="rose" />
                        )}
                    </div>

                    {data.daily.length > 0 && (
                        <Card>
                            <CardHeader title="Movimento diário" subtitle="Quantidades equivalentes por dia (passe o mouse sobre o dia para ver os números)"
                                actions={<ul className="flex flex-wrap gap-3 text-xs text-gray-700" aria-label="Legenda">
                                    {DAILY_SERIES.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${s.color}`} aria-hidden="true" />{s.label}</li>)}
                                </ul>} />
                            <div className="flex items-end gap-1.5 overflow-x-auto px-5 pb-4 pt-6 h-48" role="img"
                                aria-label={`Movimento diário: saídas ${fmtQty(data.totals.exitQuantity)}, devoluções ${fmtQty(data.totals.returnQuantity || 0)}, reposições ${fmtQty(data.totals.entryQuantity)} no período`}>
                                {dailyFull.map((d: any) => (
                                    <div key={d.date} className="flex min-w-[34px] flex-1 flex-col items-center gap-1" title={`${d.date.split('-').reverse().join('/')}: saídas ${fmtQty(d.exits)} · devoluções ${fmtQty(d.returns || 0)} · reposições ${fmtQty(d.entries)}`}>
                                        <div className="flex h-28 w-full items-end justify-center gap-0.5">
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-primary-500" style={{ height: `${(d.exits / maxDaily) * 100}%` }} />
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-sky-500" style={{ height: `${((d.returns || 0) / maxDaily) * 100}%` }} />
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-emerald-500" style={{ height: `${(d.entries / maxDaily) * 100}%` }} />
                                        </div>
                                        <span className="text-[10px] text-gray-600">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}

                    <Card>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                            <Segmented value={view} onChange={setView} options={[
                                { value: 'exits', label: `Movimentos (${movementRows.length})` },
                                { value: 'top-exits', label: 'Mais saída' },
                                { value: 'top-replenished', label: 'Mais reposição' },
                            ]} />
                            {loading && <span className="text-xs text-gray-600" role="status">Atualizando...</span>}
                        </div>
                        <div className="overflow-x-auto max-h-[60vh]">
                            {view === 'exits' && (movementRows.length ? (
                                <table className="table-base">
                                    <thead className="sticky top-0"><tr><th>Data</th><th>Documento</th><th>Setor</th><th>Produto</th><th className="!text-right">Qtd.</th><th className="!text-right">Total</th></tr></thead>
                                    <tbody>{movementRows.map((e: any, i) => {
                                        const ret = e.movement === 'return';
                                        const adj = e.movement === 'adjust';
                                        const sinal = ret ? -1 : adj ? Math.sign(e.quantity) : 1;
                                        return (
                                        <tr key={i} className={ret ? 'bg-emerald-50/60' : adj ? 'bg-rose-50/50' : ''}>
                                            <td className="whitespace-nowrap">{dateBR(e.date)}</td><td className="whitespace-nowrap">{docDe(e)}</td>
                                            <td>{e.sectorName}<p className="text-xs text-gray-500">{ret ? (e.reason ? `Devolução: ${e.reason}` : 'Devolução') : adj ? `${e.requesterName} · ${e.reason}` : e.requesterName}</p></td>
                                            <td className="font-medium text-gray-900">{ret && <span className="mr-1.5 chip bg-emerald-100 text-emerald-700">Devolução</span>}{adj && <span className="mr-1.5 chip bg-rose-100 text-rose-700">Ajuste</span>}{e.kind === 'consumo' && <span className="mr-1.5 chip bg-violet-100 text-violet-700" title="Compra para uso e consumo: entrou e saiu no mesmo ato">Consumo direto</span>}{e.productName}{e.unitType === 'fraction' && <p className="text-xs text-primary-700">{ret ? 'parte da embalagem' : 'retirada parcial'} ({fmtQty(e.packQuantity)} {e.unit})</p>}</td>
                                            <td className={`text-right font-bold whitespace-nowrap ${ret ? 'text-emerald-700' : adj ? (sinal < 0 ? 'text-rose-700' : 'text-emerald-700') : ''}`}>
                                                {ret ? '−' : adj && e.quantity > 0 ? '+' : ''}{adj ? fmtQty(e.quantity) : e.quantity} {unitFor(Math.abs(e.quantity), e.unitLabel || e.unit)}
                                            </td>
                                            <td className={`text-right ${ret ? 'text-emerald-700' : adj && sinal < 0 ? 'text-rose-700' : ''}`}>{ret ? '−' : ''}{brl(e.totalValue)}</td>
                                        </tr>); })}
                                    </tbody>
                                </table>) : <EmptyState title="Nenhuma saída no período" description="Contam como saída os pedidos entregues e as compras de uso e consumo." />)}

                            {view === 'top-exits' && (data.topExits.length ? (
                                <table className="table-base">
                                    <thead className="sticky top-0"><tr><th>#</th><th>Produto</th><th className="!text-right">Saída líquida</th><th className="!text-right">Pedidos</th><th>Maior consumidor</th><th className="!text-right">Estoque</th><th className="!text-right">Valor</th></tr></thead>
                                    <tbody>{data.topExits.map((t: any, i) => (
                                        <tr key={t.productId}>
                                            <td className="font-black text-gray-600">{i + 1}</td>
                                            <td className="font-medium text-gray-900">{t.productName}
                                                <div className="mt-1 h-1.5 w-full max-w-[220px] rounded-full bg-gray-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${(t.totalQuantity / data.topExits[0].totalQuantity) * 100}%` }} /></div>
                                            </td>
                                            <td className="text-right font-bold whitespace-nowrap">{fmtQty(t.totalQuantity)} {unitFor(t.totalQuantity, t.unit)}
                                                {t.returnedQuantity ? <p className="text-xs font-normal text-emerald-700">saiu {fmtQty(t.grossQuantity)} · voltou {fmtQty(t.returnedQuantity)}</p> : null}
                                                {t.fractionQuantity ? <p className="text-xs font-normal text-primary-700">inclui {t.fractionQuantity} {t.fractionUnit}</p> : null}</td>
                                            <td className="text-right">{t.ordersCount}</td><td>{t.topSector}</td>
                                            <td className="text-right whitespace-nowrap">{t.currentStock}{t.looseQuantity ? ` + ${t.looseQuantity} ${t.fractionUnit}` : ''}</td>
                                            <td className="text-right">{brl(t.totalValue)}</td>
                                        </tr>))}
                                    </tbody>
                                </table>) : <EmptyState title="Sem saídas no período" />)}

                            {view === 'top-replenished' && (data.topReplenished.length ? (
                                <table className="table-base">
                                    <thead className="sticky top-0"><tr><th>#</th><th>Produto</th><th className="!text-right">Reposto</th><th className="!text-right">Reposições</th><th>Fornecedores</th><th className="!text-right">Preço médio</th><th className="!text-right">Valor</th></tr></thead>
                                    <tbody>{data.topReplenished.map((t, i) => (
                                        <tr key={t.productId}>
                                            <td className="font-black text-gray-600">{i + 1}</td>
                                            <td className="font-medium text-gray-900">{t.productName}<p className="text-xs text-gray-500">NF {t.invoices.join(', ')} · última {dateBR(t.lastEntry)}</p></td>
                                            <td className="text-right font-bold whitespace-nowrap">{fmtQty(t.totalQuantity)} {unitFor(t.totalQuantity, t.unit)}</td>
                                            <td className="text-right">{t.replenishments}</td>
                                            <td className="max-w-[220px] truncate" title={t.suppliers.join(', ')}>{t.suppliers.join(', ')}</td>
                                            <td className="text-right">{brl(t.averagePrice, 4)}</td>
                                            <td className="text-right">{brl(t.totalValue)}</td>
                                        </tr>))}
                                    </tbody>
                                </table>) : <EmptyState title="Nenhuma reposição no período" description="Reposições são as entradas de notas fiscais com data de emissão no período." />)}
                        </div>
                    </Card>
                </>
            )}
        </div>
    );
};

/* ════════════════════ Relatórios clássicos (índices em memória, O(n)) ════════════════════ */
const ClassicReports: React.FC<{ tab: Exclude<Tab, 'movement'>; initialProductId?: string }> = ({ tab, initialProductId }) => {
    const { products, categories, patrimonies, patrimonySectors, patrimonyLocations } = useData();
    const today = toInputDate(new Date());
    const [f, setF] = useState({ start: toInputDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), end: today, category: 'all', product: '', sector: 'all', location: 'all', items: 'stock' as 'all' | 'stock' | 'moved' | 'zero', invoice: 'all' as 'all' | 'com' | 'sem', breakdown: 'period' as 'period' | 'month', products: initialProductId ? [initialProductId] : [] as string[] });
    const [busy, setBusy] = useState(false);


    /** Índices: entradas e saídas agrupadas por produto (uma única passada). */
    /**
     * Os números vêm do MOTOR ÚNICO no servidor (mesmas regras para todos os relatórios).
     * A tela só formata e exporta.
     */
    const run = async (format: 'pdf' | 'csv') => {
        setBusy(true);
        try { await generate(format); }
        catch (e: any) { toast.error(e.message || 'Não foi possível gerar o relatório.'); }
        finally { setBusy(false); }
    };

    const generate = async (format: 'pdf' | 'csv') => {
        const start = fromInputDate(f.start);
        const end = fromInputDate(f.end); end.setHours(23, 59, 59, 999);
        const period = `Período: ${dateBR(start)} a ${dateBR(end)}`;
        const qs = `start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}${f.category !== 'all' ? `&category=${f.category}` : ''}`;

        if (tab === 'accounting') {
            const r = await apiFetch(`/reports/accounting?${qs}&show=${f.items}&breakdown=${f.breakdown}&invoice=${f.invoice}`);
            const rotuloFiltro = { all: 'todos os itens', stock: 'somente itens com saldo em estoque', moved: 'somente itens com movimento no período', zero: 'somente itens zerados' }[f.items];
            const rotuloNota = { all: '', com: ' · somente itens com nota fiscal vinculada', sem: ' · somente itens SEM nota fiscal vinculada' }[f.invoice];
            const nfResumo = (l: any) => { const n: string[] = l.notasNumeros || []; return n.length ? n.map((x) => `#${x}`).join(', ') : '—'; };
            const mensal = f.breakdown === 'month';
            const linhas: any[] = [];
            for (const b of r.blocos) {
                for (const l of b.linhas) linhas.push({ ...l, periodo: b.periodo });
                if (mensal && b.linhas.length) linhas.push({ subtotal: true, periodo: b.periodo, valor: b.valorEstoque, itens: b.linhas.length });
            }
            const totalLinhas = linhas.filter((l) => !l.subtotal).length;
            const rotuloTotal = mensal ? `ESTOQUE EM ${r.blocos[r.blocos.length - 1]?.periodo || ''}` : 'TOTAL GERAL';
            const headers = ['Período', 'Cód.', 'Item', 'Unid.', 'Últ. mov.', 'Notas fiscais', 'Saldo ant.', 'Entradas', 'Saídas', 'Ajustes', 'Saldo atual', 'Custo méd.', 'Total R$'];
            const legenda = `${period} · ${rotuloFiltro}${rotuloNota} · ${mensal ? 'detalhado mês a mês' : 'período consolidado'} · ${totalLinhas} linha(s)`;
            if (format === 'pdf') {
                printReport('Inventário de estoque (contábil)', legenda, headers, linhas.map((l) => (l.subtotal
                    ? ['', '', `VALOR DO ESTOQUE EM ${l.periodo} (${l.itens} itens)`, '', '', '', '', '', '', '', '', '', brl(l.valor)]
                    : [l.periodo, l.codigo, l.nome + (l.fracao ? ` (${l.fracao})` : ''), l.unidade, l.ultimaMovimentacao ? dateBR(new Date(l.ultimaMovimentacao)) : '-', nfResumo(l),
                        fmtQty(l.saldoAnterior), fmtQty(l.entradas), fmtQty(l.saidas), l.ajustes ? fmtQty(l.ajustes) : '-', fmtQty(l.saldoFinal), brl(l.custoMedio), brl(l.total)])),
                    { align: ['c', 'l', 'l', 'c', 'c', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r'], landscape: true, footer: ['', '', '', '', '', '', '', '', '', '', '', rotuloTotal, brl(r.valorFinal)] });
            } else {
                await downloadXLSX(`inventario_estoque_${f.items}_${f.breakdown}${f.invoice !== 'all' ? `_${f.invoice}-nota` : ''}`, headers,
                    linhas.filter((l) => !l.subtotal).map((l) => [l.periodo, l.codigo, l.nome, l.unidade, l.ultimaMovimentacao ? dateBR(new Date(l.ultimaMovimentacao)) : '', (l.notasNumeros || []).join(', '),
                        l.saldoAnterior, l.entradas, l.saidas, l.ajustes, l.saldoFinal, l.custoMedio, l.total]),
                    ['', '', '', '', '', '', '', '', '', '', '', rotuloTotal, r.valorFinal], `Inventário de estoque (contábil) — ${legenda}`);
            }
        }

        if (tab === 'kardex') {
            const ids = f.products.length ? f.products : [];
            if (!ids.length && f.category === 'all') { toast.error('Escolha um ou mais produtos, ou uma categoria.'); return; }
            const lista = await apiFetch(`/reports/kardex?${qs}${ids.length ? `&products=${ids.join(',')}` : ''}`);
            if (!lista.length) { toast.error('Nenhum produto encontrado para o Kardex.'); return; }
            const headers = ['Data', 'Tipo', 'Documento', 'Origem/Destino', 'Entrada', 'Preço NF', 'Saída', 'Saldo'];
            const linhasDe = (k: any) => [
                [dateBR(start), 'SALDO INICIAL', '-', 'Abertura', '-', '-', '-', fmtQty(k.saldoInicial)],
                ...k.linhas.map((m: any) => [dateBR(new Date(m.data)), m.tipo, m.documento, m.origemDestino,
                    m.entrada ? `${fmtQty(m.entrada)}${m.detalhe && m.tipo === 'DEVOLUÇÃO' ? ` (${m.detalhe})` : m.detalhe && m.tipo === 'ENTRADA' ? ` (${m.detalhe})` : ''}` : '-',
                    m.precoNF ? brl(m.precoNF, 4) : '-', m.saida ? `${fmtQty(m.saida)}${m.detalhe ? ` (${m.detalhe})` : ''}` : '-', fmtQty(m.saldo)]),
            ];
            if (format === 'pdf') {
                // um produto por bloco; vários produtos saem em sequência no mesmo PDF
                const html = lista.map((k: any) => `<h2 style="margin:14px 0 4px;font-size:12pt">${escapeHtml(k.nome)} <span style="font-weight:normal;color:#6b7280">· unidade: ${escapeHtml(k.unidade)} · saldo final ${fmtQty(k.saldoFinal)}</span></h2>`
                    + htmlTable(headers, linhasDe(k), { align: ['l', 'l', 'l', 'l', 'r', 'r', 'r', 'r'] })).join('');
                printReport(lista.length === 1 ? `Ficha Kardex — ${lista[0].nome}` : `Fichas Kardex — ${lista.length} produtos`, period, [], [], { before: html });
            } else {
                const linhas: any[] = [];
                for (const k of lista) {
                    linhas.push([k.nome, dateBR(start), 'SALDO INICIAL', '', '', '', '', '', k.saldoInicial]);
                    for (const m of k.linhas) linhas.push([k.nome, dateBR(new Date(m.data)), m.tipo, m.documento, m.origemDestino, m.entrada || '', m.precoNF || '', m.saida || '', m.saldo]);
                }
                await downloadXLSX(lista.length === 1 ? `kardex_${lista[0].nome}` : 'kardex_varios', ['Produto', ...headers], linhas, undefined, `Kardex — ${period}`);
            }
        }

        if (tab === 'sectors') {
            const r = await apiFetch(`/reports/sector-consumption?${qs}`);
            const headers = ['Setor', 'Pedidos', 'Uso e consumo (notas)', 'Produtos diferentes', 'Valor consumido', '% do total'];
            if (format === 'pdf') {
                printReport('Consumo por setor', `${period}${f.category !== 'all' ? ` · categoria: ${categories.find((c) => c.id === f.category)?.name}` : ''} · já descontadas as devoluções`,
                    headers, r.linhas.map((l: any) => [l.setor, l.pedidos, l.consumoDireto || 0, l.produtos ?? '', brl(l.valor), `${l.percentual.toFixed(1)}%`]),
                    { align: ['l', 'r', 'r', 'r', 'r', 'r'], footer: ['TOTAL', '', '', '', brl(r.total), '100%'], landscape: false });
            } else {
                await downloadXLSX('consumo_setores', headers, r.linhas.map((l: any) => [l.setor, l.pedidos, l.consumoDireto || 0, l.produtos ?? '', l.valor, l.percentual]), ['TOTAL', '', '', '', r.total, 100], `Consumo por setor — ${period}`);
            }
        }

        if (tab === 'patrimony') {
            const list = patrimonies.filter((p) => (f.sector === 'all' || refId(p.sector) === f.sector) && (f.location === 'all' || refId(p.location) === f.location));
            let total = 0;
            const rows = list.map((p) => {
                const v = (Number(p.value) || 0) * (p.quantity || 1); total += v;
                return [p.tagNumber, p.name, refName(p.sector), refName(p.location), p.classification || '-', p.invoiceNumber || '-', p.status, dateBR(p.acquisitionDate, { timeZone: 'UTC' }), brl(v)];
            });
            const headers = ['Etiqueta', 'Bem', 'Setor', 'Local', 'Classificação', 'NF', 'Status', 'Aquisição', 'Valor R$'];
            if (format === 'pdf') printReport('Relatório de patrimônio', `Inventário de bens — ${plural(list.length, 'bem', 'bens')}`, headers, rows, { align: ['l', 'l', 'l', 'l', 'l', 'c', 'c', 'c', 'r'], footer: ['', '', '', '', '', '', '', 'TOTAL', brl(total)] });
            else downloadCSV('relatorio_patrimonio', headers, rows.map((r, i) => { const x = [...r]; x[8] = csvNum((Number(list[i].value) || 0) * (list[i].quantity || 1)); return x; }), ['', '', '', '', '', '', '', 'TOTAL', csvNum(total)]);
        }
    };

    const desc: Record<string, string> = {
        accounting: 'Saldo anterior, entradas, saídas, ajustes, saldo atual e valor do estoque por custo médio ponderado. Use "Mostrar" para listar somente os itens com estoque, os que tiveram movimento, os zerados ou todos, e "Nota fiscal" para ver só os itens com (ou sem) nota fiscal vinculada. Retiradas parciais são convertidas para a unidade de estoque.',
        kardex: 'Histórico cronológico de entradas e saídas de um produto com saldo linha a linha.',
        sectors: 'Quanto cada setor consumiu no período (pedidos entregues e compras de uso e consumo, já descontadas as devoluções). A prévia abaixo mostra os produtos de cada setor; o PDF e o Excel levam o resumo.',
        patrimony: 'Inventário de bens patrimoniais com setor, local, classificação contábil e valor.',
    };

    return (
        <Card className="p-5 space-y-5">
            <p className="text-sm text-gray-600">{desc[tab]}</p>
            {tab !== 'patrimony' && <AtalhosPeriodo aoEscolher={(ini, fimP) => setF({ ...f, start: ini, end: fimP })} />}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {tab !== 'patrimony' && <>
                    <Input label="Data inicial" type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                    <Input label="Data final" type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
                </>}
                {(tab === 'accounting' || tab === 'kardex' || tab === 'sectors') && (
                    <Select label="Categoria" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                        <option value="all">Todas</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                )}
                {tab === 'accounting' && (
                    <Select label="Detalhar" value={f.breakdown} onChange={(e) => setF({ ...f, breakdown: e.target.value as any })}>
                        <option value="period">Período consolidado</option>
                        <option value="month">Mês a mês (com subtotal)</option>
                    </Select>
                )}
                {tab === 'accounting' && (
                    <Select label="Mostrar" value={f.items} onChange={(e) => setF({ ...f, items: e.target.value as any })}>
                        <option value="stock">Somente itens com estoque</option>
                        <option value="moved">Somente itens com movimento no período</option>
                        <option value="zero">Somente itens zerados</option>
                        <option value="all">Todos os itens cadastrados</option>
                    </Select>
                )}
                {tab === 'accounting' && (
                    <Select label="Nota fiscal" value={f.invoice} onChange={(e) => setF({ ...f, invoice: e.target.value as any })}>
                        <option value="all">Todos (com ou sem nota)</option>
                        <option value="com">Somente com nota fiscal vinculada</option>
                        <option value="sem">Somente sem nota fiscal vinculada</option>
                    </Select>
                )}
                {tab === 'kardex' && (
                    <div className="md:col-span-4 space-y-2">
                        <SearchSelect
                            label="Adicionar produto ao Kardex (ou deixe vazio e escolha só a categoria)"
                            value="" onChange={(valor) => valor && !f.products.includes(valor) && setF({ ...f, products: [...f.products, valor] })}
                            options={products.filter((p) => !f.products.includes(p.id)).map((p) => ({ value: p.id, label: p.name, description: `${p.category?.name || 'Sem categoria'} · estoque ${p.quantity} ${p.unit}`, keywords: `${p.description || ''} ${p.barcode || ''}` }))}
                            placeholder="Buscar e adicionar produto..." searchPlaceholder="Buscar por nome, descrição ou código de barras..."
                            emptyText="Nenhum produto encontrado."
                        />
                        {f.products.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {f.products.map((id) => (
                                    <span key={id} className="inline-flex items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-sm text-primary-800">
                                        {products.find((p) => p.id === id)?.name || id}
                                        <button type="button" aria-label="Remover" onClick={() => setF({ ...f, products: f.products.filter((x) => x !== id) })} className="font-bold text-primary-500 hover:text-red-600">×</button>
                                    </span>
                                ))}
                                <button type="button" onClick={() => setF({ ...f, products: [] })} className="text-xs font-semibold text-gray-500 hover:text-red-600">limpar</button>
                            </div>
                        )}
                    </div>
                )}
                {tab === 'patrimony' && <>
                    <Select label="Setor" value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}>
                        <option value="all">Todos</option>{patrimonySectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                    <Select label="Local" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })}>
                        <option value="all">Todos</option>{patrimonyLocations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                </>}
            </div>
            {tab === 'sectors' && f.start && f.end && f.start <= f.end && (() => { const fimDia = fromInputDate(f.end); fimDia.setHours(23, 59, 59, 999); return <ConsumoSetoresPainel inicio={fromInputDate(f.start)} fim={fimDia} categoria={f.category} />; })()}
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
                <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} loading={busy} onClick={() => run('csv')}>{tab === 'patrimony' ? 'Excel (CSV)' : 'Excel'}</Button>
                <Button icon={<IconPrint className="h-4 w-4" />} loading={busy} onClick={() => run('pdf')}>Gerar PDF</Button>
            </div>
        </Card>
    );
};

const Reports: React.FC<{ openKardexProductId?: string | null; onOpenKardexHandled?: () => void }> = ({ openKardexProductId, onOpenKardexHandled }) => {
    const [tab, setTab] = useState<Tab>(openKardexProductId ? 'kardex' : 'indicadores');
    useEffect(() => { if (openKardexProductId) { setTab('kardex'); onOpenKardexHandled?.(); } }, [openKardexProductId, onOpenKardexHandled]);
    return (
        <div>
            <PageHeader title="Relatórios" subtitle="Movimentação semanal e mensal, inventário, kardex, consumo e patrimônio." icon={<IconChart />} />
            <div className="mb-5 overflow-x-auto">
                <Segmented value={tab} onChange={setTab} options={[
                    { value: 'indicadores', label: 'Indicadores' },
                    { value: 'movement', label: 'Saídas e reposições' },
                    { value: 'compras', label: 'Lista de compras' },
                    { value: 'accounting', label: 'Inventário contábil' },
                    { value: 'kardex', label: 'Kardex' },
                    { value: 'sectors', label: 'Consumo por setor' },
                    { value: 'patrimony', label: 'Lista de bens' },
                    { value: 'patrimonio_analise', label: 'Patrimônio' },
                ]} />
            </div>
            {tab === 'indicadores' ? <IndicatorsPanel /> : tab === 'movement' ? <MovementReport /> : tab === 'compras' ? <PurchaseSuggestion /> : tab === 'patrimonio_analise' ? <PatrimonyAnalysis />
                : <ClassicReports key={tab} tab={tab as any} initialProductId={tab === 'kardex' && openKardexProductId ? openKardexProductId : undefined} />}
        </div>
    );
};

export default Reports;
