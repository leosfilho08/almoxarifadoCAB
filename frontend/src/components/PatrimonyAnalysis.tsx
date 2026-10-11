import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Segmented, Spinner, StatCard } from './ui/Common';
import { IconDownload, IconPrint, IconAlert, IconBox, IconCheck } from './ui/Icons';
import { getPatrimonyAnalysis, saveDepreciationRules } from '../lib/api';
import { brl, dateBR } from '../lib/format';
import { printReport, downloadXLSX } from '../lib/print';
import { useAuth } from '../context/AuthContext';
import { PERMISSIONS, hasPermission } from '../lib/permissions';

type Lista = 'sem_responsavel' | 'sem_local' | 'parados' | 'depreciados';

/**
 * Patrimônio com análise: pendências de cadastro, bens parados, totais e depreciação.
 * Só dentro do sistema (com login). A ficha pública da plaqueta continua sem valores.
 */
export const PatrimonyAnalysis: React.FC = () => {
    const { user } = useAuth();
    const podeEditar = hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any);
    const [parado, setParado] = useState(24);
    const [d, setD] = useState<any>(null);
    const [lista, setLista] = useState<Lista>('sem_responsavel');
    const [agrupar, setAgrupar] = useState<'classificacao' | 'setor'>('classificacao');
    const [regras, setRegras] = useState<any[]>([]);
    const [salvando, setSalvando] = useState(false);

    const carregar = () => getPatrimonyAnalysis(parado).then((r) => { setD(r); setRegras(r.regras); }).catch((e) => toast.error(e.message));
    useEffect(() => { carregar(); }, [parado]); // eslint-disable-line

    if (!d) return <Spinner label="Analisando o patrimônio..." />;
    const r = d.resumo;
    const filtrados = d.linhas.filter((l: any) => lista === 'sem_responsavel' ? !l.responsavel : lista === 'sem_local' ? !l.local : lista === 'parados' ? l.parado : l.totalmenteDepreciado);
    const grupos = agrupar === 'classificacao' ? d.porClassificacao : d.porSetor;

    const salvarRegras = async () => {
        setSalvando(true);
        try { await saveDepreciationRules(regras); toast.success('Regras de depreciação salvas.'); await carregar(); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const cabecalho = ['Tombamento', 'Bem', 'Classificação', 'Setor', 'Local', 'Responsável', 'Aquisição', 'Valor aquisição', 'Taxa a.a.', 'Depreciado (%)', 'Depreciação acumulada', 'Valor líquido', 'Última movimentação'];
    const linhaDe = (l: any) => [l.tombamento, l.nome, l.classificacao, l.setor, l.local || '', l.responsavel || '', l.aquisicao ? dateBR(l.aquisicao) : '',
        l.valorAquisicao, l.taxaAnual, l.percentual, l.acumulada, l.liquido, l.ultimaMovimentacao ? dateBR(l.ultimaMovimentacao) : ''];

    return (
        <div className="space-y-5">
            <Card className="p-4 flex flex-wrap items-end justify-between gap-3">
                <p className="text-sm text-gray-600 flex-1 min-w-[260px]">
                    Análise do patrimônio com <b>depreciação linear</b> por classificação. Visível só para quem tem acesso aos relatórios — a ficha aberta pela plaqueta continua <b>sem valores</b>.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                    <div>
                        <label htmlFor="meses-parado" className="field-label">Parado há mais de (meses)</label>
                        <input id="meses-parado" type="number" min="1" max="120" className="field !w-28" value={parado} onChange={(e) => setParado(Number(e.target.value) || 24)} />
                    </div>
                    <Button variant="outline" icon={<IconDownload className="h-4 w-4" />}
                        onClick={() => downloadXLSX('patrimonio_depreciacao', cabecalho, d.linhas.map(linhaDe), ['', '', '', '', '', '', 'TOTAL', r.valorAquisicao, '', '', r.depreciacao, r.valorLiquido, ''], 'Patrimônio — depreciação e valor líquido')}>Excel</Button>
                    <Button icon={<IconPrint className="h-4 w-4" />}
                        onClick={() => printReport('Patrimônio — depreciação por classificação', `Referência: ${dateBR(d.referencia)} · ${r.registros} registro(s)`,
                            ['Classificação', 'Bens', 'Valor de aquisição', 'Depreciação acumulada', 'Valor líquido', 'Totalmente depreciados'],
                            d.porClassificacao.map((g: any) => [g.grupo, g.bens, brl(g.valorAquisicao), brl(g.depreciacao), brl(g.valorLiquido), g.totalmenteDepreciados]),
                            { align: ['l', 'r', 'r', 'r', 'r', 'r'], footer: ['TOTAL', r.bens, brl(r.valorAquisicao), brl(r.depreciacao), brl(r.valorLiquido), r.totalmenteDepreciados] })}>PDF</Button>
                </div>
            </Card>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard title="Valor de aquisição" value={brl(r.valorAquisicao)} description={`${r.bens} bem(ns)`} icon={<IconBox />} tone="sky" />
                <StatCard title="Depreciação acumulada" value={brl(r.depreciacao)} description={`${r.totalmenteDepreciados} totalmente depreciado(s)`} icon={<IconAlert />} tone="amber" />
                <StatCard title="Valor contábil líquido" value={brl(r.valorLiquido)} icon={<IconCheck />} tone="emerald" />
                <StatCard title="Pendências de cadastro" value={r.semResponsavel + r.semLocal} description={`${r.semResponsavel} sem responsável · ${r.semLocal} sem local`} icon={<IconAlert />} tone="rose" />
            </div>

            <Card>
                <CardHeader title="Totais" actions={<Segmented value={agrupar} onChange={setAgrupar} options={[{ value: 'classificacao', label: 'Por classificação' }, { value: 'setor', label: 'Por setor' }]} />} />
                <div className="overflow-x-auto">
                    <table className="table-base">
                        <thead><tr><th>{agrupar === 'classificacao' ? 'Classificação' : 'Setor'}</th><th className="!text-right">Bens</th><th className="!text-right">Aquisição</th><th className="!text-right">Depreciação</th><th className="!text-right">Líquido</th></tr></thead>
                        <tbody>{grupos.map((g: any) => (
                            <tr key={g.grupo}><td className="font-semibold">{g.grupo}</td><td className="text-right">{g.bens}</td><td className="text-right">{brl(g.valorAquisicao)}</td>
                                <td className="text-right text-amber-700">{brl(g.depreciacao)}</td><td className="text-right font-bold">{brl(g.valorLiquido)}</td></tr>
                        ))}</tbody>
                    </table>
                </div>
            </Card>

            <Card>
                <CardHeader title="Bens que pedem atenção"
                    actions={<Segmented value={lista} onChange={setLista} options={[
                        { value: 'sem_responsavel', label: `Sem responsável (${r.semResponsavel})` }, { value: 'sem_local', label: `Sem local (${r.semLocal})` },
                        { value: 'parados', label: `Parados (${r.parados})` }, { value: 'depreciados', label: `Depreciados (${r.totalmenteDepreciados})` },
                    ]} />} />
                {!filtrados.length ? <p className="p-5 text-sm text-gray-500">Nenhum bem nesta situação.</p> : (
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead><tr><th>Tombamento</th><th>Bem</th><th>Setor</th><th>Local</th><th>Responsável</th><th>Última mov.</th><th className="!text-right">Líquido</th></tr></thead>
                            <tbody>{filtrados.slice(0, 200).map((l: any) => (
                                <tr key={l.id}><td className="font-mono text-xs">{l.tombamento}</td><td className="font-semibold">{l.nome}<span className="block text-xs text-gray-500">{l.classificacao}</span></td>
                                    <td>{l.setor}</td><td>{l.local || <Badge variant="warning">sem local</Badge>}</td><td>{l.responsavel || <Badge variant="warning">sem responsável</Badge>}</td>
                                    <td className="text-xs">{l.ultimaMovimentacao ? dateBR(l.ultimaMovimentacao) : '—'}</td><td className="text-right">{brl(l.liquido)}</td></tr>
                            ))}</tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Card>
                <CardHeader title="Regras de depreciação" subtitle="Taxa anual e valor residual por classificação. As marcadas como “padrão” são sugestões — confirme com a contabilidade." />
                <div className="overflow-x-auto">
                    <table className="table-base">
                        <thead><tr><th>Classificação</th><th className="!text-right">Taxa ao ano (%)</th><th className="!text-right">Vida útil</th><th className="!text-right">Residual (%)</th><th>Origem</th></tr></thead>
                        <tbody>{regras.map((g, i) => (
                            <tr key={g.classification}>
                                <td className="font-semibold">{g.classification}</td>
                                <td className="text-right"><input aria-label={`Taxa de ${g.classification}`} type="number" min="0" max="100" step="0.5" disabled={!podeEditar} className="field !w-20 !py-1 text-right"
                                    value={g.annualRate} onChange={(e) => setRegras(regras.map((x, j) => (j === i ? { ...x, annualRate: Number(e.target.value) } : x)))} /></td>
                                <td className="text-right text-sm text-gray-600">{g.annualRate ? `${Math.round((100 / g.annualRate) * 10) / 10} anos` : '—'}</td>
                                <td className="text-right"><input aria-label={`Residual de ${g.classification}`} type="number" min="0" max="100" step="1" disabled={!podeEditar} className="field !w-20 !py-1 text-right"
                                    value={g.residualPercent} onChange={(e) => setRegras(regras.map((x, j) => (j === i ? { ...x, residualPercent: Number(e.target.value) } : x)))} /></td>
                                <td><Badge variant={g.origem === 'definida' ? 'success' : 'secondary'}>{g.origem}</Badge></td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
                {podeEditar && <div className="flex justify-end border-t border-gray-100 p-3"><Button onClick={salvarRegras} loading={salvando}>Salvar regras</Button></div>}
            </Card>
        </div>
    );
};
