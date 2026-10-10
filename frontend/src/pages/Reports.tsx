import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { OrderStatus, UnitType, Product } from '../types';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PurchaseSuggestion } from '../components/PurchaseSuggestion';
import { PageHeader, Segmented, Spinner, EmptyState, StatCard } from '../components/ui/Common';
import { IconChart, IconChevronLeft, IconChevronRight, IconDownload, IconPrint, IconArrowDown, IconArrowUp, IconBox, IconClipboard, IconAlert } from '../components/ui/Icons';
import { getStockMovementReport, getStockAdjustments, StockMovementReport } from '../lib/api';
import { PeriodType, periodRange, periodLabel, shiftPeriod, toInputDate, toInputMonth, fromInputDate } from '../lib/dates';
import { brl, num, dateBR, shortId, round2, refId, refName } from '../lib/format';
import { printReport, downloadCSV, csvNum } from '../lib/print';
import { toPackQty, stockEquivalent, isFractionable, saiuDoEstoque, dataDaSaida } from '../lib/units';

type Tab = 'movement' | 'accounting' | 'kardex' | 'sectors' | 'patrimony' | 'compras';
type MovementView = 'exits' | 'top-exits' | 'top-replenished';

const fmtQty = (n: number) => num(n, Number.isInteger(n) ? 0 : 2);

/* ════════════════════ Movimentação semanal / mensal (servidor) ════════════════════ */
const MovementReport: React.FC = () => {
    const [type, setType] = useState<PeriodType>('week');
    const [ref, setRef] = useState(new Date());
    const [view, setView] = useState<MovementView>('exits');
    const [data, setData] = useState<StockMovementReport | null>(null);
    const [loading, setLoading] = useState(false);
    const range = useMemo(() => periodRange(type, ref), [type, ref]);
    const label = periodLabel(type, ref);

    const load = useCallback(async () => {
        setLoading(true);
        try { setData(await getStockMovementReport(range.start, range.end)); }
        catch (e: any) { toast.error(e.message); setData(null); }
        finally { setLoading(false); }
    }, [range]);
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
    const ajustes = data?.adjustments || [];

    const subtitle = `${type === 'week' ? 'Relatório semanal' : 'Relatório mensal'} — ${label} (${dateBR(range.start)} a ${dateBR(range.end)})`;
    const maxDaily = Math.max(1, ...(data?.daily || []).map((d: any) => Math.max(d.exits, d.entries, d.returns || 0)));

    const exportRows = () => {
        if (!data) return null;
        if (view === 'exits') {
            const sign = (e: any) => (e.movement === 'return' ? -1 : 1);
            const unitCost = (e: any) => (e.unitType === 'fraction' ? e.unitCost / (e.unitsPerPack || 1) : e.unitCost);
            return {
                title: 'Saídas e devoluções de produtos',
                headers: ['Data', 'Movimento', 'Pedido', 'Setor', 'Solicitante / motivo', 'Produto', 'Qtd.', 'Unidade', 'Custo unit.', 'Total R$'],
                align: ['l', 'l', 'l', 'l', 'l', 'l', 'r', 'c', 'r', 'r'],
                rows: movementRows.map((e: any) => [dateBR(e.date), e.movement === 'return' ? 'DEVOLUÇÃO' : e.movement === 'adjust' ? 'AJUSTE INVENT.' : 'Saída', `#${shortId(e.orderId)}`, e.sectorName, e.movement === 'return' ? (e.reason || '-') : e.requesterName, e.productName,
                    sign(e) * e.quantity, e.unitLabel || e.unit, brl(unitCost(e), 4), brl(sign(e) * e.totalValue)]),
                csv: movementRows.map((e: any) => [dateBR(e.date), e.movement === 'return' ? 'Devolução' : e.movement === 'adjust' ? 'Ajuste de inventário' : 'Saída', shortId(e.orderId), e.sectorName, e.movement === 'return' ? (e.reason || '') : e.requesterName, e.productName,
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
          <div class="kpi"><small>Pedidos atendidos</small><strong>${t.exitOrders}</strong></div><div class="kpi"><small>Valor das saídas</small><strong>${brl(t.exitValue)}</strong></div>
          <div class="kpi"><small>Devoluções</small><strong>${fmtQty(t.returnQuantity || 0)} (${brl(t.returnValue || 0)})</strong></div>
          ${t.adjustmentCount ? `<div class="kpi"><small>Ajustes de inventário</small><strong>${fmtQty(t.adjustmentQuantity || 0)} (${brl(t.adjustmentValue || 0)})</strong></div>` : ''}
          <div class="kpi"><small>Itens repostos</small><strong>${fmtQty(t.entryQuantity)}</strong></div><div class="kpi"><small>Valor das reposições</small><strong>${brl(t.entryValue)}</strong></div></div>`;
        printReport(r.title, subtitle, r.headers, r.rows, { align: r.align, footer: r.footer, before: kpis });
    };
    const doCsv = () => {
        const r = exportRows(); if (!r) return;
        const slug = `${view}_${type === 'week' ? 'semanal' : 'mensal'}_${toInputDate(range.start)}`;
        downloadCSV(slug, r.headers, r.csv, r.csvFooter);
    };

    return (
        <div className="space-y-5">
            <Card className="p-4">
                <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                    <Segmented value={type} onChange={(v) => setType(v)} options={[{ value: 'week', label: 'Semanal' }, { value: 'month', label: 'Mensal' }]} />
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setRef(shiftPeriod(type, ref, -1))} aria-label="Período anterior"><IconChevronLeft className="h-4 w-4" /></Button>
                        {type === 'week'
                            ? <input type="date" className="field w-44" aria-label="Data de referência do período" value={toInputDate(ref)} onChange={(e) => e.target.value && setRef(fromInputDate(e.target.value))} />
                            : <input type="month" className="field w-44" value={toInputMonth(ref)} onChange={(e) => e.target.value && setRef(fromInputDate(`${e.target.value}-01`))} />}
                        <Button variant="outline" size="sm" onClick={() => setRef(shiftPeriod(type, ref, 1))} aria-label="Próximo período"><IconChevronRight className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => setRef(new Date())}>Atual</Button>
                    </div>
                    <p className="text-sm font-bold text-gray-800 xl:ml-2">{label}</p>
                    <div className="flex gap-2 xl:ml-auto">
                        <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={doCsv} disabled={!data || loading}>Excel (CSV)</Button>
                        <Button icon={<IconPrint className="h-4 w-4" />} onClick={doPdf} disabled={!data || loading}>PDF / Imprimir</Button>
                    </div>
                </div>
            </Card>

            {loading && !data ? <Spinner label="Processando relatório no servidor..." /> : data && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <StatCard title="Saídas (equiv.)" value={fmtQty(data.totals.exitQuantity)} description={`${data.totals.exitOrders} pedido(s) · ${data.totals.exitProducts} produto(s)`} icon={<IconArrowDown />} tone="rose" />
                        <StatCard title="Devoluções" value={fmtQty(data.totals.returnQuantity || 0)} description={`${data.totals.returnCount || 0} lançamento(s) · ${brl(data.totals.returnValue || 0)} · líquido ${brl(netValue)}`} icon={<IconClipboard />} tone="sky" />
                        <StatCard title="Reposições" value={fmtQty(data.totals.entryQuantity)} description={`${data.totals.entryDocuments} nota(s) fiscal(is)`} icon={<IconArrowUp />} tone="emerald" />
                        <StatCard title="Valor reposto" value={brl(data.totals.entryValue)} description={`${data.totals.entryProducts} produto(s)`} icon={<IconBox />} tone="sky" />
                        {!!data.totals.adjustmentCount && (
                            <StatCard title="Ajustes de inventário" value={fmtQty(data.totals.adjustmentQuantity || 0)}
                                description={`${data.totals.adjustmentCount} item(ns) · impacto ${brl(data.totals.adjustmentValue || 0)}${data.totals.adjustmentLoss ? ` · perdas ${brl(data.totals.adjustmentLoss)}` : ''}`}
                                icon={<IconAlert />} tone="rose" />
                        )}
                    </div>

                    {data.daily.length > 0 && (
                        <Card>
                            <CardHeader title="Movimento diário" subtitle="Barras: saídas (laranja), devoluções (azul) e reposições (verde)" />
                            <div className="flex items-end gap-1.5 overflow-x-auto px-5 pb-4 pt-6 h-48">
                                {data.daily.map((d: any) => (
                                    <div key={d.date} className="flex min-w-[34px] flex-1 flex-col items-center gap-1" title={`${d.date.split('-').reverse().join('/')}: saídas ${fmtQty(d.exits)} · devoluções ${fmtQty(d.returns || 0)} · reposições ${fmtQty(d.entries)}`}>
                                        <div className="flex h-28 w-full items-end justify-center gap-0.5">
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-primary-500" style={{ height: `${(d.exits / maxDaily) * 100}%` }} />
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-sky-500" style={{ height: `${((d.returns || 0) / maxDaily) * 100}%` }} />
                                            <div className="w-1/3 max-w-[12px] rounded-t bg-emerald-500" style={{ height: `${(d.entries / maxDaily) * 100}%` }} />
                                        </div>
                                        <span className="text-[10px] text-gray-500">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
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
                            {loading && <span className="text-xs text-gray-500">Atualizando...</span>}
                        </div>
                        <div className="overflow-x-auto max-h-[60vh]">
                            {view === 'exits' && (movementRows.length ? (
                                <table className="table-base">
                                    <thead className="sticky top-0"><tr><th>Data</th><th>Pedido</th><th>Setor</th><th>Produto</th><th className="!text-right">Qtd.</th><th className="!text-right">Total</th></tr></thead>
                                    <tbody>{movementRows.map((e: any, i) => {
                                        const ret = e.movement === 'return';
                                        const adj = e.movement === 'adjust';
                                        const sinal = ret ? -1 : adj ? Math.sign(e.quantity) : 1;
                                        return (
                                        <tr key={i} className={ret ? 'bg-emerald-50/60' : adj ? 'bg-rose-50/50' : ''}>
                                            <td className="whitespace-nowrap">{dateBR(e.date)}</td><td>#{shortId(e.orderId)}</td>
                                            <td>{e.sectorName}<p className="text-xs text-gray-500">{ret ? (e.reason ? `Devolução: ${e.reason}` : 'Devolução') : adj ? `${e.requesterName} · ${e.reason}` : e.requesterName}</p></td>
                                            <td className="font-medium text-gray-900">{ret && <span className="mr-1.5 chip bg-emerald-100 text-emerald-700">Devolução</span>}{adj && <span className="mr-1.5 chip bg-rose-100 text-rose-700">Ajuste</span>}{e.productName}{e.unitType === 'fraction' && <p className="text-xs text-primary-700">{ret ? 'parte da embalagem' : 'retirada parcial'} ({fmtQty(e.packQuantity)} {e.unit})</p>}</td>
                                            <td className={`text-right font-bold whitespace-nowrap ${ret ? 'text-emerald-700' : adj ? (sinal < 0 ? 'text-rose-700' : 'text-emerald-700') : ''}`}>
                                                {ret ? '−' : adj && e.quantity > 0 ? '+' : ''}{adj ? fmtQty(e.quantity) : e.quantity} {e.unitLabel || e.unit}
                                            </td>
                                            <td className={`text-right ${ret ? 'text-emerald-700' : adj && sinal < 0 ? 'text-rose-700' : ''}`}>{ret ? '−' : ''}{brl(e.totalValue)}</td>
                                        </tr>); })}
                                    </tbody>
                                </table>) : <EmptyState title="Nenhuma saída no período" description="Somente pedidos autorizados contam como saída." />)}

                            {view === 'top-exits' && (data.topExits.length ? (
                                <table className="table-base">
                                    <thead className="sticky top-0"><tr><th>#</th><th>Produto</th><th className="!text-right">Saída líquida</th><th className="!text-right">Pedidos</th><th>Maior consumidor</th><th className="!text-right">Estoque</th><th className="!text-right">Valor</th></tr></thead>
                                    <tbody>{data.topExits.map((t: any, i) => (
                                        <tr key={t.productId}>
                                            <td className="font-black text-gray-400">{i + 1}</td>
                                            <td className="font-medium text-gray-900">{t.productName}
                                                <div className="mt-1 h-1.5 w-full max-w-[220px] rounded-full bg-gray-100"><div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${(t.totalQuantity / data.topExits[0].totalQuantity) * 100}%` }} /></div>
                                            </td>
                                            <td className="text-right font-bold whitespace-nowrap">{fmtQty(t.totalQuantity)} {t.unit}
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
                                            <td className="font-black text-gray-400">{i + 1}</td>
                                            <td className="font-medium text-gray-900">{t.productName}<p className="text-xs text-gray-500">NF {t.invoices.join(', ')} · última {dateBR(t.lastEntry)}</p></td>
                                            <td className="text-right font-bold whitespace-nowrap">{fmtQty(t.totalQuantity)} {t.unit}</td>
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
const ClassicReports: React.FC<{ tab: Exclude<Tab, 'movement'> }> = ({ tab }) => {
    const { orders, products, productEntries, categories, sectors, patrimonies, patrimonySectors, patrimonyLocations } = useData();
    const today = toInputDate(new Date());
    const [f, setF] = useState({ start: toInputDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), end: today, category: 'all', product: '', sector: 'all', location: 'all', items: 'stock' as 'all' | 'stock' | 'moved' | 'zero', breakdown: 'period' as 'period' | 'month' });
    const [busy, setBusy] = useState(false);

    const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

    /** Índices: entradas e saídas agrupadas por produto (uma única passada). */
    const buildIndex = () => {
        const entries = new Map<string, { date: Date; qty: number; price: number; doc: string; who: string }[]>();
        for (const e of productEntries) {
            const d = new Date(e.issueDate);
            for (const i of e.items) {
                const id = refId(i.productId); if (!id) continue;
                if (!entries.has(id)) entries.set(id, []);
                entries.get(id)!.push({ date: d, qty: i.quantity, price: i.price, doc: `NF ${e.invoiceNumber}`, who: e.supplierId?.name || 'N/D' });
            }
        }
        const exits = new Map<string, { date: Date; qty: number; raw: number; unitType: UnitType; doc: string; who: string; sectorId: string }[]>();
        for (const o of orders) {
            if (!saiuDoEstoque(o)) continue;          // reservado e não retirado ainda está na prateleira
            const d = dataDaSaida(o);
            for (const i of o.items) {
                const id = refId(i.productId); if (!id) continue;
                const p = productById.get(id) || (i.productId as Product);
                const ut = (i.unitType || 'pack') as UnitType;
                if (!exits.has(id)) exits.set(id, []);
                exits.get(id)!.push({ date: d, qty: toPackQty(p, i.quantity, ut), raw: i.quantity, unitType: ut, doc: `PED #${shortId(o.id)}`, who: o.sectorId?.name || 'N/D', sectorId: refId(o.sectorId) });
            }
            // Devoluções entram como saída negativa (o material voltou ao estoque)
            for (const r of o.returns || []) {
                const rd = new Date(r.returnedAt);
                for (const i of r.items) {
                    const id = refId(i.productId); if (!id) continue;
                    const p = productById.get(id) || (i.productId as Product);
                    const ut = (i.unitType || 'pack') as UnitType;
                    if (!exits.has(id)) exits.set(id, []);
                    exits.get(id)!.push({ date: rd, qty: -toPackQty(p, i.quantity, ut), raw: -i.quantity, unitType: ut, doc: `DEV #${shortId(o.id)}`, who: o.sectorId?.name || 'N/D', sectorId: refId(o.sectorId) });
                }
            }
        }
        return { entries, exits };
    };

    const run = async (format: 'pdf' | 'csv') => {
        setBusy(true);
        try {
            // Ajustes de inventário entram como movimento próprio (sem eles o saldo não fecha)
            const inicio = fromInputDate(f.start);
            const fim = fromInputDate(f.end); fim.setHours(23, 59, 59, 999);
            const ajustes = (tab === 'kardex' || tab === 'accounting')
                ? await getStockAdjustments(new Date(2000, 0, 1), fim).catch(() => [])
                : [];
            generate(format, ajustes);
        } catch (e: any) {
            toast.error(e.message || 'Não foi possível gerar o relatório.');
        } finally { setBusy(false); }
    };

    const generate = (format: 'pdf' | 'csv', ajustes: any[] = []) => {
        const start = fromInputDate(f.start);
        const end = fromInputDate(f.end); end.setHours(23, 59, 59, 999);
        const period = `Período: ${dateBR(start)} a ${dateBR(end)}`;

        // Ajustes agrupados por produto (quantidade em unidades de estoque, + sobra / − falta)
        const ajustesPorProduto = new Map<string, { date: Date; qty: number; doc: string; who: string }[]>();
        for (const a of ajustes) {
            if (!ajustesPorProduto.has(a.productId)) ajustesPorProduto.set(a.productId, []);
            ajustesPorProduto.get(a.productId)!.push({ date: new Date(a.date), qty: a.quantity, doc: `INV ${a.countName}`, who: a.closedByName || 'Inventário' });
        }
        const somaAjustes = (id: string, de: Date, ate: Date) =>
            (ajustesPorProduto.get(id) || []).reduce((s, x) => (x.date >= de && x.date <= ate ? s + x.qty : s), 0);

        if (tab === 'accounting') {
            const { entries, exits } = buildIndex();
            const list = products.filter((p) => p.isActive !== false && (f.category === 'all' || p.category?.id === f.category)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

            /** Faixas do relatório: o período inteiro, ou um bloco por mês (para períodos longos). */
            const faixas: { rotulo: string; de: Date; ate: Date }[] = [];
            if (f.breakdown === 'month') {
                const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
                while (cursor <= end) {
                    const fimMes = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
                    faixas.push({
                        rotulo: cursor.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }),
                        de: new Date(Math.max(cursor.getTime(), start.getTime())),
                        ate: new Date(Math.min(fimMes.getTime(), end.getTime())),
                    });
                    cursor.setMonth(cursor.getMonth() + 1);
                }
            } else {
                faixas.push({ rotulo: `${dateBR(start)} a ${dateBR(end)}`, de: start, ate: end });
            }

            const sum = (arr: { date: Date; qty: number }[], fn: (d: Date) => boolean) => arr.reduce((s2, x) => (fn(x.date) ? s2 + x.qty : s2), 0);
            const ultima = (p: Product, de: Date, ate: Date) => {
                const datas = [...(entries.get(p.id) || []), ...(exits.get(p.id) || [])]
                    .filter((x) => x.date >= de && x.date <= ate).map((x) => x.date.getTime());
                const ajs = (ajustesPorProduto.get(p.id) || []).filter((x) => x.date >= de && x.date <= ate).map((x) => x.date.getTime());
                const todas = [...datas, ...ajs];
                return todas.length ? new Date(Math.max(...todas)) : null;
            };

            let grand = 0;
            const linhas: any[] = [];
            faixas.forEach((faixa, idxFaixa) => {
                const doBloco = list.map((p) => {
                    const ent = entries.get(p.id) || [];
                    const ex = exits.get(p.id) || [];
                    const current = stockEquivalent(p);
                    const finalBalance = current - sum(ent, (d) => d > faixa.ate) + sum(ex, (d) => d > faixa.ate)
                        - somaAjustes(p.id, new Date(faixa.ate.getTime() + 1), new Date(8640000000000000));
                    const inQ = sum(ent, (d) => d >= faixa.de && d <= faixa.ate);
                    const outQ = sum(ex, (d) => d >= faixa.de && d <= faixa.ate);
                    const adjQ = somaAjustes(p.id, faixa.de, faixa.ate);
                    const initial = finalBalance - inQ + outQ - adjQ;
                    const upTo = ent.filter((x) => x.date <= faixa.ate);
                    const qty = upTo.reduce((s2, x) => s2 + x.qty, 0);
                    const cost = qty > 0 ? upTo.reduce((s2, x) => s2 + x.qty * x.price, 0) / qty : p.price || 0;
                    return { p, faixa, initial, inQ, outQ, adjQ, finalBalance, cost, total: round2(finalBalance * cost), ultimaMov: ultima(p, faixa.de, faixa.ate) };
                }).filter((r) => {
                    if (f.items === 'stock') return r.finalBalance > 0;
                    if (f.items === 'zero') return r.finalBalance <= 0;
                    if (f.items === 'moved') return r.inQ !== 0 || r.outQ !== 0 || r.adjQ !== 0;
                    return true;
                });
                linhas.push(...doBloco);
                // No modo mês a mês, o total de cada mês fecha o bloco; o geral fica só no fim
                if (f.breakdown === 'month' && doBloco.length) {
                    const somaMes = round2(doBloco.reduce((s2, r) => s2 + r.total, 0));
                    linhas.push({ subtotal: true, faixa, valor: somaMes, itens: doBloco.length });
                }
                // O valor do estoque é uma FOTO, não um fluxo: no modo mês a mês o total
                // geral é o fechamento do último mês, nunca a soma dos meses.
                if (idxFaixa === faixas.length - 1) grand = round2(doBloco.reduce((s2, r) => s2 + r.total, 0));
            });

            const headers = ['Período', 'Cód.', 'Item', 'Unid.', 'Últ. mov.', 'Saldo ant.', 'Entradas', 'Saídas', 'Ajustes', 'Saldo atual', 'Custo méd.', 'Total R$'];
            const rotuloFiltro = { all: 'todos os itens', stock: 'somente itens com saldo em estoque', moved: 'somente itens com movimento no período', zero: 'somente itens zerados' }[f.items];
            const totalItens = linhas.filter((l) => !l.subtotal).length;
            const legenda = `${period} · ${rotuloFiltro} · ${f.breakdown === 'month' ? 'detalhado mês a mês' : 'período consolidado'} · ${totalItens} linha(s)`;

            const linhaPdf = (l: any) => (l.subtotal
                ? ['', '', `VALOR DO ESTOQUE EM ${l.faixa.rotulo} (${l.itens} itens)`, '', '', '', '', '', '', '', '', brl(l.valor)]
                : [l.faixa.rotulo, shortId(l.p.id), l.p.name + (isFractionable(l.p) ? ` (1 ${l.p.unit} = ${l.p.unitsPerPack} ${l.p.fractionUnit})` : ''), l.p.unit,
                    l.ultimaMov ? dateBR(l.ultimaMov) : '-', fmtQty(l.initial), fmtQty(l.inQ), fmtQty(l.outQ), l.adjQ ? fmtQty(l.adjQ) : '-',
                    fmtQty(l.finalBalance), brl(l.cost), brl(l.total)]);

            if (format === 'pdf') printReport('Inventário de estoque (contábil)', legenda, headers, linhas.map(linhaPdf),
                { align: ['c', 'l', 'l', 'c', 'c', 'r', 'r', 'r', 'r', 'r', 'r', 'r'], landscape: true,
                  footer: ['', '', '', '', '', '', '', '', '', '', f.breakdown === 'month' ? `ESTOQUE EM ${faixas[faixas.length - 1]?.rotulo}` : 'TOTAL GERAL', brl(grand)] });
            else downloadCSV(`inventario_estoque_${f.items}_${f.breakdown}`, headers,
                linhas.filter((l) => !l.subtotal).map((l) => [l.faixa.rotulo, shortId(l.p.id), l.p.name, l.p.unit, l.ultimaMov ? dateBR(l.ultimaMov) : '',
                    csvNum(l.initial, 3), csvNum(l.inQ, 3), csvNum(l.outQ, 3), csvNum(l.adjQ, 3), csvNum(l.finalBalance, 3), csvNum(l.cost), csvNum(l.total)]),
                ['', '', '', '', '', '', '', '', '', '', f.breakdown === 'month' ? `ESTOQUE EM ${faixas[faixas.length - 1]?.rotulo}` : 'TOTAL GERAL', csvNum(grand)]);
        }

        if (tab === 'kardex') {
            const p = productById.get(f.product);
            if (!p) { toast.error('Selecione um produto.'); return; }
            const { entries, exits } = buildIndex();
            const ent = entries.get(p.id) || [];
            const ex = exits.get(p.id) || [];
            let balance = ent.filter((x) => x.date < start).reduce((s, x) => s + x.qty, 0)
                - ex.filter((x) => x.date < start).reduce((s, x) => s + x.qty, 0)
                + somaAjustes(p.id, new Date(0), new Date(start.getTime() - 1));
            const moves = [
                ...ent.filter((x) => x.date >= start && x.date <= end).map((x) => ({ ...x, type: 'ENTRADA', in: x.qty, out: 0, label: '' })),
                ...ex.filter((x) => x.date >= start && x.date <= end).map((x) => x.qty < 0
                    ? ({ ...x, price: 0, type: 'DEVOLUÇÃO', in: -x.qty, out: 0, label: x.unitType === 'fraction' ? `${-x.raw} ${p.fractionUnit}` : '' })
                    : ({ ...x, price: 0, type: 'SAÍDA', in: 0, out: x.qty, label: x.unitType === 'fraction' ? `${x.raw} ${p.fractionUnit}` : '' })),
                ...(ajustesPorProduto.get(p.id) || []).filter((x) => x.date >= start && x.date <= end).map((x) => ({
                    ...x, price: 0, type: 'AJUSTE INVENT.', in: x.qty > 0 ? x.qty : 0, out: x.qty < 0 ? -x.qty : 0, label: '',
                })),
            ].sort((a, b) => a.date.getTime() - b.date.getTime());
            const headers = ['Data', 'Tipo', 'Documento', 'Origem/Destino', 'Entrada', 'Preço NF', 'Saída', 'Saldo'];
            const rows: (string | number)[][] = [[dateBR(start), 'SALDO INICIAL', '-', 'Abertura', '-', '-', '-', fmtQty(balance)]];
            for (const m of moves) {
                balance += m.in - m.out;
                rows.push([dateBR(m.date), m.type, m.doc, m.who, m.in ? `${fmtQty(m.in)}${m.type === 'DEVOLUÇÃO' && m.label ? ` (${m.label})` : ''}` : '-', m.price ? brl(m.price, 4) : '-', m.out ? `${fmtQty(m.out)}${m.label ? ` (${m.label})` : ''}` : '-', fmtQty(balance)]);
            }
            if (format === 'pdf') printReport(`Ficha Kardex — ${p.name}`, `${period} · unidade: ${p.unit}`, headers, rows, { align: ['l', 'l', 'l', 'l', 'r', 'r', 'r', 'r'] });
            else downloadCSV(`kardex_${shortId(p.id)}`, headers, rows);
        }

        if (tab === 'sectors') {
            const { entries } = buildIndex();
            const avg = new Map<string, number>();
            for (const [id, list] of entries) {
                const q = list.reduce((s, x) => s + x.qty, 0);
                avg.set(id, q ? list.reduce((s, x) => s + x.qty * x.price, 0) / q : 0);
            }
            const agg = new Map<string, { items: number; value: number; orders: Set<string> }>();
            for (const o of orders) {
                if (!saiuDoEstoque(o)) continue;
                const d = dataDaSaida(o);
                if (d < start || d > end) continue;
                const sid = refId(o.sectorId);
                const a = agg.get(sid) || { items: 0, value: 0, orders: new Set<string>() };
                a.orders.add(o.id);
                for (const i of o.items) {
                    const id = refId(i.productId);
                    const p = productById.get(id);
                    const packQ = toPackQty(p, i.quantity, (i.unitType || 'pack') as UnitType);
                    a.items += i.quantity;
                    a.value = round2(a.value + round2(packQ * (avg.get(id) || p?.price || 0)));
                }
                agg.set(sid, a);
            }
            for (const o of orders) {
                if (o.status !== OrderStatus.Authorized) continue;
                for (const r of o.returns || []) {
                    const d = new Date(r.returnedAt);
                    if (d < start || d > end) continue;
                    const a = agg.get(refId(o.sectorId));
                    if (!a) continue;
                    for (const i of r.items) {
                        const id = refId(i.productId);
                        const p = productById.get(id);
                        const packQ = toPackQty(p, i.quantity, (i.unitType || 'pack') as UnitType);
                        a.items -= i.quantity;
                        a.value = round2(a.value - round2(packQ * (avg.get(id) || p?.price || 0)));
                    }
                }
            }
            const rows = sectors.map((s) => ({ s, a: agg.get(s.id) })).filter((x) => x.a).sort((x, y) => y.a!.value - x.a!.value);
            const total = rows.reduce((t, x) => round2(t + x.a!.value), 0);
            const headers = ['Setor', 'Pedidos', 'Itens retirados', 'Valor requisitado', '% do total'];
            const data = rows.map((x) => [x.s.name, x.a!.orders.size, x.a!.items, brl(x.a!.value), `${total ? ((x.a!.value / total) * 100).toFixed(1) : 0}%`]);
            if (format === 'pdf') printReport('Consumo por setor', period, headers, data, { align: ['l', 'r', 'r', 'r', 'r'], footer: ['TOTAL', '', '', brl(total), '100%'], landscape: false });
            else downloadCSV('consumo_setores', headers, rows.map((x) => [x.s.name, x.a!.orders.size, x.a!.items, csvNum(x.a!.value), csvNum(total ? (x.a!.value / total) * 100 : 0, 1)]), ['TOTAL', '', '', csvNum(total), '100']);
        }

        if (tab === 'patrimony') {
            const list = patrimonies.filter((p) => (f.sector === 'all' || refId(p.sector) === f.sector) && (f.location === 'all' || refId(p.location) === f.location));
            let total = 0;
            const rows = list.map((p) => {
                const v = (Number(p.value) || 0) * (p.quantity || 1); total += v;
                return [p.tagNumber, p.name, refName(p.sector), refName(p.location), p.classification || '-', p.invoiceNumber || '-', p.status, dateBR(p.acquisitionDate, { timeZone: 'UTC' }), brl(v)];
            });
            const headers = ['Etiqueta', 'Bem', 'Setor', 'Local', 'Classificação', 'NF', 'Status', 'Aquisição', 'Valor R$'];
            if (format === 'pdf') printReport('Relatório de patrimônio', `Inventário de bens — ${list.length} item(ns)`, headers, rows, { align: ['l', 'l', 'l', 'l', 'l', 'c', 'c', 'c', 'r'], footer: ['', '', '', '', '', '', '', 'TOTAL', brl(total)] });
            else downloadCSV('relatorio_patrimonio', headers, rows.map((r, i) => { const x = [...r]; x[8] = csvNum((Number(list[i].value) || 0) * (list[i].quantity || 1)); return x; }), ['', '', '', '', '', '', '', 'TOTAL', csvNum(total)]);
        }
    };

    const desc: Record<string, string> = {
        accounting: 'Saldo anterior, entradas, saídas, ajustes, saldo atual e valor do estoque por custo médio ponderado. Use "Mostrar" para listar somente os itens com estoque, os que tiveram movimento, os zerados ou todos. Retiradas parciais são convertidas para a unidade de estoque.',
        kardex: 'Histórico cronológico de entradas e saídas de um produto com saldo linha a linha.',
        sectors: 'Quanto cada setor consumiu no período (pedidos autorizados), em quantidade e valor.',
        patrimony: 'Inventário de bens patrimoniais com setor, local, classificação contábil e valor.',
    };

    return (
        <Card className="p-5 space-y-5">
            <p className="text-sm text-gray-600">{desc[tab]}</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {tab !== 'patrimony' && <>
                    <Input label="Data inicial" type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                    <Input label="Data final" type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
                </>}
                {tab === 'accounting' && (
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
                {tab === 'kardex' && (
                    <SearchSelect
                        label="Produto" className="md:col-span-2"
                        value={f.product} onChange={(valor) => setF({ ...f, product: valor })}
                        options={products.map((p) => ({ value: p.id, label: p.name, description: `${p.category?.name || 'Sem categoria'} · estoque ${p.quantity} ${p.unit}`, keywords: `${p.description || ''} ${p.barcode || ''}` }))}
                        placeholder="Selecione o produto..." searchPlaceholder="Buscar por nome, descrição ou código de barras..."
                        emptyText="Nenhum produto encontrado."
                    />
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
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
                <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} loading={busy} onClick={() => run('csv')}>Excel (CSV)</Button>
                <Button icon={<IconPrint className="h-4 w-4" />} loading={busy} onClick={() => run('pdf')}>Gerar PDF</Button>
            </div>
        </Card>
    );
};

const Reports: React.FC = () => {
    const [tab, setTab] = useState<Tab>('movement');
    return (
        <div>
            <PageHeader title="Relatórios" subtitle="Movimentação semanal e mensal, inventário, kardex, consumo e patrimônio." icon={<IconChart />} />
            <div className="mb-5 overflow-x-auto">
                <Segmented value={tab} onChange={setTab} options={[
                    { value: 'movement', label: 'Saídas e reposições' },
                    { value: 'compras', label: 'Lista de compras' },
                    { value: 'accounting', label: 'Inventário contábil' },
                    { value: 'kardex', label: 'Kardex' },
                    { value: 'sectors', label: 'Consumo por setor' },
                    { value: 'patrimony', label: 'Patrimônio' },
                ]} />
            </div>
            {tab === 'movement' ? <MovementReport /> : tab === 'compras' ? <PurchaseSuggestion /> : <ClassicReports key={tab} tab={tab as any} />}
        </div>
    );
};

export default Reports;
