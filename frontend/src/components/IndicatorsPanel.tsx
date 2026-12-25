import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Spinner, StatCard, EmptyState } from './ui/Common';
import { IconDownload, IconPrint, IconCart, IconAlert, IconCheck, IconClipboard } from './ui/Icons';
import { getIndicators, setSectorBudget } from '../lib/api';
import { brl, dateBR } from '../lib/format';
import { printReport, downloadXLSX, htmlTable } from '../lib/print';
import { useAuth } from '../context/AuthContext';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import { cn } from './ui/cn';

const pct = (v: number | null | undefined) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const horas = (h: number | null) => (h == null ? '—' : h < 48 ? `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h` : `${(h / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`);

/** Painel para a direção: evolução, gasto por setor e orçamento, processo e inventário. */
export const IndicatorsPanel: React.FC = () => {
    const { user } = useAuth();
    const podeOrcar = hasPermission(user as any, PERMISSIONS.SECTOR_WRITE as any);
    const hoje = new Date();
    const [ref, setRef] = useState(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`);
    const [d, setD] = useState<any>(null);
    const [carregando, setCarregando] = useState(true);
    const [editando, setEditando] = useState<Record<string, string>>({});

    const carregar = () => { setCarregando(true); getIndicators(ref).then(setD).catch((e) => toast.error(e.message)).finally(() => setCarregando(false)); };
    useEffect(carregar, [ref]); // eslint-disable-line

    const maxBarra = useMemo(() => (d ? Math.max(1, ...d.evolucao.map((e: any) => Math.max(e.gasto, e.gastoAnoPassado))) : 1), [d]);

    const salvarOrcamento = async (setorId: string) => {
        const bruto = editando[setorId];
        try {
            await setSectorBudget(setorId, bruto === '' ? null : Number(String(bruto).replace(',', '.')));
            toast.success('Orçamento salvo.');
            setEditando((e) => { const n = { ...e }; delete n[setorId]; return n; });
            carregar();
        } catch (e: any) { toast.error(e.message); }
    };

    const exportarExcel = () => d && downloadXLSX(`gasto_por_setor_${ref}`, ['Setor', ...d.meses, 'Total', 'Média mensal', 'Orçamento mensal', 'Uso no mês (%)'],
        d.porSetor.map((s: any) => [s.setor, ...s.valores, s.total, s.mediaMensal, s.orcamento ?? '', s.usoOrcamento ?? '']),
        ['TOTAL', ...d.evolucao.map((e: any) => e.gasto), d.resumo.gastoPeriodo, '', '', ''], `Gasto com material por setor — 12 meses até ${d.referencia}`);

    const imprimir = () => {
        if (!d) return;
        const r = d.resumo; const p = d.processo;
        const kpis = `<div class="kpis"><div class="kpi"><small>Gasto em ${d.referencia}</small><strong>${brl(r.gastoMes)}</strong></div>
          <div class="kpi"><small>vs mês anterior</small><strong>${pct(r.variacaoMesAnterior)}</strong></div>
          <div class="kpi"><small>vs mesmo mês do ano passado</small><strong>${pct(r.variacaoAnoPassado)}</strong></div>
          <div class="kpi"><small>Pedidos no mês</small><strong>${r.pedidosMes}</strong></div>
          <div class="kpi"><small>Aprovação (mediana)</small><strong>${horas(p.horasAprovacaoMediana)}</strong></div>
          <div class="kpi"><small>Retirada após aprovar</small><strong>${horas(p.horasRetiradaMediana)}</strong></div></div>`;
        const evolucao = '<h2>Evolução mensal</h2>' + htmlTable(['Mês', 'Gasto', 'Mesmo mês ano passado', 'Variação anual', 'Reposições', 'Pedidos'],
            d.evolucao.map((e: any) => [e.rotulo, brl(e.gasto), brl(e.gastoAnoPassado), pct(e.variacaoAnoPassado), brl(e.reposicao), e.pedidos]), { align: ['l', 'r', 'r', 'r', 'r', 'r'] });
        const perdas = d.perdas.length ? '<h2>Perdas de inventário por categoria</h2>' + htmlTable(['Categoria', 'Produtos', 'Valor'], d.perdas.map((x: any) => [x.categoria, x.produtos, brl(x.valor)]), { align: ['l', 'r', 'r'] }) : '';
        printReport(`Indicadores do almoxarifado — ${d.referencia}`, '12 meses até o mês de referência', ['Setor', 'Gasto no mês', 'Orçamento', 'Uso', 'Média mensal', 'Total 12 meses'],
            d.porSetor.map((s: any) => [s.setor, brl(s.gastoMesAtual), s.orcamento != null ? brl(s.orcamento) : '—', s.usoOrcamento != null ? `${s.usoOrcamento}%` : '—', brl(s.mediaMensal), brl(s.total)]),
            { align: ['l', 'r', 'r', 'r', 'r', 'r'], before: kpis + evolucao + perdas + '<h2>Gasto por setor</h2>' });
    };

    if (carregando && !d) return <Spinner label="Calculando indicadores..." />;
    if (!d) return null;
    const r = d.resumo; const p = d.processo;

    return (
        <div className="space-y-5">
            <Card className="p-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <label htmlFor="mes-ref" className="field-label">Mês de referência</label>
                    <input id="mes-ref" type="month" className="field !w-48" value={ref} onChange={(e) => e.target.value && setRef(e.target.value)} />
                </div>
                <p className="text-sm text-gray-500 flex-1 min-w-[240px]">Valores pelo custo médio, já descontadas as devoluções — os mesmos números dos relatórios. Comparação com o mês anterior e com o mesmo mês do ano passado.</p>
                <div className="flex gap-2">
                    <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={exportarExcel}>Excel</Button>
                    <Button icon={<IconPrint className="h-4 w-4" />} onClick={imprimir}>PDF</Button>
                </div>
            </Card>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard title={`Gasto em ${d.referencia}`} value={brl(r.gastoMes)} icon={<IconCart />} tone="sky"
                    description={`${pct(r.variacaoMesAnterior)} vs mês anterior · ${pct(r.variacaoAnoPassado)} vs ano passado`} />
                <StatCard title="Pedidos no mês" value={r.pedidosMes} icon={<IconClipboard />} tone="indigo" description={`${p.viaQr} via QR nos 12 meses`} />
                <StatCard title="Setores acima de 80%" value={r.setoresAcimaDe80} icon={<IconAlert />} tone={r.setoresAcimaDe80 ? 'rose' : 'emerald'}
                    description={`${r.setoresComOrcamento} setor(es) com orçamento`} />
                <StatCard title="Acurácia do inventário" value={r.ultimaAcuracia != null ? `${r.ultimaAcuracia}%` : '—'} icon={<IconCheck />} tone="emerald"
                    description={`Perdas no período: ${brl(r.perdasPeriodo)}`} />
            </div>

            <Card>
                <CardHeader title="Evolução do gasto" subtitle="Barras laranja: cada mês · cinza: mesmo mês do ano passado" />
                <div className="overflow-x-auto px-4 pb-4">
                    <div className="flex min-w-[640px] items-end gap-2 h-56 pt-4">
                        {d.evolucao.map((e: any) => (
                            <div key={e.mes} className="flex flex-1 flex-col items-center gap-1">
                                <span className="text-[10px] font-semibold text-gray-600 whitespace-nowrap">{brl(e.gasto).replace('R$', '').trim()}</span>
                                <div className="flex w-full items-end justify-center gap-0.5 h-40">
                                    <div className="w-2/5 rounded-t bg-gray-300" style={{ height: `${(e.gastoAnoPassado / maxBarra) * 100}%` }} title={`Ano passado: ${brl(e.gastoAnoPassado)}`} />
                                    <div className="w-2/5 rounded-t bg-primary-500" style={{ height: `${(e.gasto / maxBarra) * 100}%` }} title={`${e.rotulo}: ${brl(e.gasto)}`} />
                                </div>
                                <span className="text-[10px] text-gray-500">{e.rotulo}</span>
                                {e.variacaoAnoPassado != null && <span className={cn('text-[10px] font-bold', e.variacaoAnoPassado > 0 ? 'text-rose-600' : 'text-emerald-600')}>{pct(e.variacaoAnoPassado)}</span>}
                            </div>
                        ))}
                    </div>
                </div>
            </Card>

            <Card>
                <CardHeader title="Gasto por setor e orçamento" subtitle={podeOrcar ? 'Clique no orçamento para definir o valor mensal de cada setor' : undefined} />
                {!d.porSetor.length ? <EmptyState title="Sem consumo no período" /> : (
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead><tr><th>Setor</th>{d.meses.slice(-6).map((m: string) => <th key={m} className="!text-right">{m}</th>)}<th className="!text-right">Média</th><th className="!text-right">Orçamento</th><th>Uso no mês</th></tr></thead>
                            <tbody>
                                {d.porSetor.map((s: any) => (
                                    <tr key={s.setorId}>
                                        <td className="font-semibold">{s.setor}</td>
                                        {s.valores.slice(-6).map((v: number, i: number) => <td key={i} className="text-right whitespace-nowrap">{v ? brl(v) : '—'}</td>)}
                                        <td className="text-right whitespace-nowrap">{brl(s.mediaMensal)}</td>
                                        <td className="text-right whitespace-nowrap">
                                            {editando[s.setorId] !== undefined ? (
                                                <span className="inline-flex items-center gap-1">
                                                    <input aria-label={`Orçamento de ${s.setor}`} className="field !w-24 !py-1 text-right" value={editando[s.setorId]} autoFocus
                                                        onChange={(e) => setEditando({ ...editando, [s.setorId]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && salvarOrcamento(s.setorId)} />
                                                    <button type="button" className="text-xs font-bold text-emerald-700" onClick={() => salvarOrcamento(s.setorId)}>Salvar</button>
                                                </span>
                                            ) : (
                                                <button type="button" disabled={!podeOrcar} className={cn('rounded px-1', podeOrcar && 'hover:bg-gray-100 underline decoration-dotted')}
                                                    onClick={() => setEditando({ ...editando, [s.setorId]: s.orcamento != null ? String(s.orcamento) : '' })}>
                                                    {s.orcamento != null ? brl(s.orcamento) : podeOrcar ? 'definir' : '—'}
                                                </button>
                                            )}
                                        </td>
                                        <td className="min-w-[140px]">
                                            {s.usoOrcamento != null ? (
                                                <div>
                                                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                                                        <div className={cn('h-full rounded-full', s.alerta === 'estourado' ? 'bg-rose-500' : s.alerta === 'atencao' ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, s.usoOrcamento)}%` }} />
                                                    </div>
                                                    <span className={cn('text-xs font-bold', s.alerta === 'estourado' ? 'text-rose-600' : s.alerta === 'atencao' ? 'text-amber-700' : 'text-emerald-700')}>
                                                        {s.usoOrcamento}%{s.alerta === 'estourado' ? ' · estourado' : s.alerta === 'atencao' ? ' · atenção' : ''}
                                                    </span>
                                                </div>
                                            ) : <span className="text-xs text-gray-600">sem orçamento</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card>
                    <CardHeader title="Processo (12 meses)" subtitle="Mediana: metade dos pedidos foi mais rápida que isso" />
                    <div className="grid grid-cols-2 gap-3 p-4">
                        <StatCard title="Tempo para aprovar" value={horas(p.horasAprovacaoMediana)} tone="sky" />
                        <StatCard title="Retirada após aprovar" value={horas(p.horasRetiradaMediana)} tone="indigo" />
                        <StatCard title="Pedidos negados" value={p.percentualNegados != null ? `${p.percentualNegados}%` : '—'} tone="amber" />
                        <StatCard title="Reservas paradas 7+ dias" value={p.reservasParadas7Dias} tone={p.reservasParadas7Dias ? 'rose' : 'emerald'} description={`${p.pendentes} pedido(s) pendente(s)`} />
                    </div>
                </Card>
                <Card>
                    <CardHeader title="Inventário" subtitle="Acurácia: itens que bateram com o sistema em cada contagem" />
                    <div className="p-4 space-y-3">
                        {d.acuracia.length ? d.acuracia.slice(-6).map((a: any) => (
                            <div key={a.contagem + a.data} className="flex items-center gap-3 text-sm">
                                <span className="w-40 truncate" title={a.contagem}>{a.contagem}</span>
                                <div className="h-2 flex-1 rounded-full bg-gray-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${a.acuracia || 0}%` }} /></div>
                                <span className="w-24 text-right text-xs text-gray-600">{a.acuracia ?? '—'}% · {dateBR(a.data)}</span>
                            </div>
                        )) : <p className="text-sm text-gray-500">Nenhuma contagem conciliada ainda.</p>}
                        {d.perdas.length > 0 && (
                            <div className="border-t border-gray-100 pt-3">
                                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-gray-500">Perdas por categoria</p>
                                {d.perdas.map((x: any) => <p key={x.categoria} className="flex justify-between text-sm"><span>{x.categoria} <Badge variant="secondary">{x.produtos}</Badge></span><b className="text-rose-700">{brl(x.valor)}</b></p>)}
                            </div>
                        )}
                    </div>
                </Card>
            </div>
        </div>
    );
};
