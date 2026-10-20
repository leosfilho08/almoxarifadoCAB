import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { EmptyState, Spinner, StatCard } from './ui/Common';
import { IconDownload, IconPrint, IconAlert, IconCart, IconBox } from './ui/Icons';
import { getPurchaseSuggestion } from '../lib/api';
import { brl, dateBR } from '../lib/format';
import { printReport, downloadXLSX } from '../lib/print';
import { useData } from '../context/DataContext';

/**
 * Lista de compras sugerida: o que está no ponto de reposição e quanto comprar
 * para cobrir os próximos dias, pelo consumo médio real (saídas − devoluções).
 */
export const PurchaseSuggestion: React.FC = () => {
    const [dias, setDias] = useState(30);
    const [janela, setJanela] = useState(90);
    // Limite geral = o mesmo do alerta de estoque baixo (salvo no servidor, igual em todos os computadores)
    const { settings } = useData();
    const [limite, setLimite] = useState(settings.lowStockDefault);
    const [dados, setDados] = useState<any>(null);
    const [carregando, setCarregando] = useState(true);

    const carregar = () => {
        setCarregando(true);
        getPurchaseSuggestion({ dias, janela, limite }).then(setDados).catch((e) => toast.error(e.message)).finally(() => setCarregando(false));
    };
    useEffect(() => { carregar(); }, []); // eslint-disable-line

    const linhasRelatorio = () => (dados?.linhas || []).map((l: any) => [
        l.name, l.category, `${l.disponivel} ${l.unit}`, `${l.pontoReposicao}${l.pontoProprio ? '' : ' (geral)'}`,
        `${l.consumoNoPeriodo} em ${janela}d`, l.diasRestantes == null ? '—' : `${l.diasRestantes} dia(s)`,
        `${l.sugerido} ${l.unit}`, brl(l.precoReferencia), brl(l.valorEstimado), l.ultimoFornecedor || '—',
    ]);

    return (
        <div className="space-y-5">
            <Card className="p-4 space-y-3">
                <p className="text-sm text-gray-600">
                    Produtos no <b>ponto de reposição</b> (definido no cadastro de cada produto; sem ele, o limite geral) e a quantidade sugerida para cobrir os próximos dias,
                    pelo <b>consumo real</b> do período (saídas menos devoluções). É uma sugestão para a cotação — ajuste conforme o fornecedor.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <Input label="Cobrir quantos dias" type="number" min="1" max="365" value={dias} onChange={(e) => setDias(Number(e.target.value) || 30)} />
                    <Input label="Consumo dos últimos (dias)" type="number" min="7" max="365" value={janela} onChange={(e) => setJanela(Number(e.target.value) || 90)} />
                    <Input label="Limite geral (sem ponto próprio)" type="number" min="0" value={limite} onChange={(e) => setLimite(Number(e.target.value) || 0)} />
                    <Button onClick={carregar} loading={carregando}>Calcular</Button>
                </div>
            </Card>

            {carregando && !dados ? <Spinner label="Calculando..." /> : dados && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <StatCard title="Itens a comprar" value={dados.totalItens} description="No ponto de reposição" icon={<IconCart />} tone="amber" />
                        <StatCard title="Urgentes" value={dados.linhas.filter((l: any) => l.urgente).length} description="Zerados ou acabam em menos de 7 dias" icon={<IconAlert />} tone="rose" />
                        <StatCard title="Valor estimado" value={brl(dados.valorTotal)} description="Pelo último preço pago" icon={<IconBox />} tone="emerald" />
                    </div>
                    <Card>
                        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-gray-100 p-3">
                            <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} disabled={!dados.linhas.length}
                                onClick={() => downloadXLSX('lista_de_compras', ['Produto', 'Categoria', 'Unidade', 'Disponível', 'Ponto de reposição', 'Consumo no período', 'Dura (dias)', 'Comprar', 'Preço ref.', 'Valor', 'Último fornecedor'],
                                    dados.linhas.map((l: any) => [l.name, l.category, l.unit, l.disponivel, l.pontoReposicao, l.consumoNoPeriodo, l.diasRestantes ?? '', l.sugerido, l.precoReferencia, l.valorEstimado, l.ultimoFornecedor]),
                                    ['', '', '', '', '', '', '', '', 'TOTAL', dados.valorTotal, ''], `Lista de compras sugerida — cobertura de ${dias} dias, consumo dos últimos ${janela} dias`)}>Excel</Button>
                            <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} disabled={!dados.linhas.length}
                                onClick={() => printReport('Lista de compras sugerida', `Cobertura de ${dias} dias · consumo dos últimos ${janela} dias · ${dados.totalItens} item(ns)`,
                                    ['Produto', 'Categoria', 'Disponível', 'Ponto', 'Consumo', 'Dura', 'Comprar', 'Preço ref.', 'Valor', 'Último fornecedor'], linhasRelatorio(),
                                    { align: ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'l'], landscape: true, footer: ['', '', '', '', '', '', '', 'TOTAL', brl(dados.valorTotal), ''] })}>PDF</Button>
                        </div>
                        {!dados.linhas.length ? <EmptyState title="Nada para comprar agora" description="Nenhum produto está no ponto de reposição." /> : (
                            <div className="overflow-x-auto">
                                <table className="table-base">
                                    <thead><tr><th>Produto</th><th className="!text-right">Disponível</th><th className="!text-right">Ponto</th><th className="!text-right">Consumo</th><th className="!text-right">Dura</th><th className="!text-right">Comprar</th><th className="!text-right">Valor</th><th>Último fornecedor</th></tr></thead>
                                    <tbody>
                                        {dados.linhas.map((l: any) => (
                                            <tr key={l.productId} className={l.urgente ? 'bg-rose-50/60' : ''}>
                                                <td>
                                                    <div className="flex items-center gap-2">
                                                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-gray-200 bg-white">{l.thumbUrl && <img src={l.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />}</div>
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-gray-900 break-words">{l.name} {l.urgente && <Badge variant="danger">Urgente</Badge>}</p>
                                                            <p className="text-xs text-gray-500">{l.category}{l.reservado ? ` · ${l.reservado} reservado(s)` : ''}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="text-right whitespace-nowrap">{l.disponivel} <span className="text-xs text-gray-500">{l.unit}</span></td>
                                                <td className="text-right">{l.pontoReposicao}{!l.pontoProprio && <span className="block text-[10px] text-gray-400">geral</span>}</td>
                                                <td className="text-right whitespace-nowrap">{l.consumoNoPeriodo}<span className="block text-[10px] text-gray-400">{l.consumoDiario}/dia</span></td>
                                                <td className="text-right whitespace-nowrap">{l.diasRestantes == null ? '—' : `${l.diasRestantes} d`}</td>
                                                <td className="text-right font-black text-primary-700 whitespace-nowrap">{l.sugerido} <span className="text-xs font-semibold">{l.unit}</span></td>
                                                <td className="text-right">{brl(l.valorEstimado)}</td>
                                                <td className="text-xs text-gray-600">{l.ultimoFornecedor || '—'}{l.ultimaCompra && <span className="block text-gray-400">{dateBR(l.ultimaCompra)}</span>}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </>
            )}
        </div>
    );
};
