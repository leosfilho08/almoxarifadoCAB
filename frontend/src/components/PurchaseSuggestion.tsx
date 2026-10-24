import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { EmptyState, Segmented, Spinner, StatCard } from './ui/Common';
import { IconDownload, IconPrint, IconAlert, IconCart, IconBox, IconTruck } from './ui/Icons';
import { getPurchaseSuggestion } from '../lib/api';
import { brl, dateBR } from '../lib/format';
import { printReport, downloadXLSX, htmlTable, escapeHtml } from '../lib/print';
import { cn } from './ui/cn';

type Visao = 'lista' | 'fornecedor';

/**
 * Lista de compras: o que chegou ao estoque mínimo e quanto comprar para alcançar o estoque ideal.
 * Dá para marcar os itens, ajustar a quantidade e escolher de qual fornecedor comprar cada um
 * (pelo histórico de quem já vendeu), gerando uma cotação por empresa.
 */
export const PurchaseSuggestion: React.FC = () => {
    const [dias, setDias] = useState(30);
    const [janela, setJanela] = useState(90);
    const [limite, setLimite] = useState(() => Number(localStorage.getItem('gap-low-stock')) || 20);
    const [dados, setDados] = useState<any>(null);
    const [carregando, setCarregando] = useState(true);
    const [visao, setVisao] = useState<Visao>('lista');
    const [marcados, setMarcados] = useState<Set<string>>(new Set());
    const [quantidades, setQuantidades] = useState<Record<string, number>>({});
    /** De qual fornecedor comprar cada item (vazio = nunca foi comprado) */
    const [escolha, setEscolha] = useState<Record<string, string>>({});

    const carregar = () => {
        setCarregando(true);
        getPurchaseSuggestion({ dias, janela, limite })
            .then((r: any) => {
                setDados(r);
                // começa com tudo marcado, na quantidade sugerida e no fornecedor mais recente
                setMarcados(new Set(r.linhas.map((l: any) => l.productId)));
                setQuantidades(Object.fromEntries(r.linhas.map((l: any) => [l.productId, l.sugerido])));
                setEscolha(Object.fromEntries(r.linhas.map((l: any) => [l.productId, l.fornecedores?.[0]?.supplierId || ''])));
            })
            .catch((e: any) => toast.error(e.message))
            .finally(() => setCarregando(false));
    };
    useEffect(() => { carregar(); }, []); // eslint-disable-line

    const qtd = (l: any) => quantidades[l.productId] ?? l.sugerido;
    const precoDe = (l: any) => {
        const f = (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId]);
        return f ? f.ultimoPreco : l.precoReferencia;
    };
    const selecionadas = useMemo(() => (dados?.linhas || []).filter((l: any) => marcados.has(l.productId)), [dados, marcados]);
    const totalSelecionado = useMemo(
        () => selecionadas.reduce((s: number, l: any) => s + qtd(l) * precoDe(l), 0),
        [selecionadas, quantidades, escolha], // eslint-disable-line
    );

    /** Agrupa o que está marcado pelo fornecedor escolhido em cada item. */
    const grupos = useMemo(() => {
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

    const alternar = (id: string) => setMarcados((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const marcarTodos = (ligar: boolean) => setMarcados(ligar ? new Set((dados?.linhas || []).map((l: any) => l.productId)) : new Set());
    const nomeFornecedor = (l: any) => (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId])?.nome || '';

    const cabecalho = ['Produto', 'Categoria', 'Unidade', 'Disponível', 'Estoque mínimo', 'Estoque ideal', 'Consumo no período', 'Dura (dias)', 'Comprar', 'Preço ref.', 'Valor', 'Fornecedor'];
    const exportarExcel = () => {
        if (!selecionadas.length) { toast.error('Marque ao menos um item.'); return; }
        downloadXLSX('lista_de_compras', cabecalho,
            selecionadas.map((l: any) => [l.name, l.category, l.unit, l.disponivel, l.estoqueMinimo, l.estoqueIdeal,
                l.consumoNoPeriodo, l.diasRestantes ?? '', qtd(l), precoDe(l), Math.round(qtd(l) * precoDe(l) * 100) / 100, nomeFornecedor(l)]),
            ['', '', '', '', '', '', '', '', '', 'TOTAL', Math.round(totalSelecionado * 100) / 100, ''],
            `Lista de compras — ${selecionadas.length} item(ns), cobertura de ${dias} dias`);
    };

    /** PDF: lista única ou uma cotação por fornecedor. */
    const imprimir = () => {
        if (!selecionadas.length) { toast.error('Marque ao menos um item.'); return; }
        if (visao === 'lista') {
            printReport('Lista de compras', `${selecionadas.length} item(ns) · cobertura de ${dias} dias · consumo dos últimos ${janela} dias`,
                ['Produto', 'Unid.', 'Disponível', 'Mínimo', 'Ideal', 'Comprar', 'Preço ref.', 'Valor', 'Fornecedor'],
                selecionadas.map((l: any) => [l.name, l.unit, l.disponivel, l.estoqueMinimo, l.estoqueIdeal, qtd(l), brl(precoDe(l)), brl(qtd(l) * precoDe(l)), nomeFornecedor(l) || '—']),
                { align: ['l', 'c', 'r', 'r', 'r', 'r', 'r', 'r', 'l'], landscape: true, footer: ['', '', '', '', '', '', 'TOTAL', brl(totalSelecionado), ''] });
            return;
        }
        const blocos = grupos.map((g) => `<h2 style="margin:16px 0 4px">${escapeHtml(g.nome)} <span style="font-weight:normal;color:#6b7280">· ${g.itens.length} item(ns) · ${brl(g.total)}</span></h2>`
            + htmlTable(['Produto', 'Unid.', 'Comprar', 'Último preço', 'Valor', 'Última compra'],
                g.itens.map((l: any) => {
                    const f = (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId]);
                    return [l.name, l.unit, qtd(l), f ? brl(f.ultimoPreco) : '—', brl(qtd(l) * precoDe(l)), f ? dateBR(f.ultimaCompra) : '—'];
                }), { align: ['l', 'c', 'r', 'r', 'r', 'c'] })).join('');
        printReport('Compras por fornecedor', `${selecionadas.length} item(ns) em ${grupos.length} fornecedor(es) · total ${brl(totalSelecionado)}`,
            [], [], { before: blocos, landscape: false });
    };

    if (carregando && !dados) return <Spinner label="Calculando..." />;
    if (!dados) return null;

    return (
        <div className="space-y-5">
            <Card className="p-4 space-y-3">
                <p className="text-sm text-gray-600">
                    Produtos que chegaram ao <b>estoque mínimo</b>, e quanto comprar para alcançar o <b>estoque ideal</b> — os dois definidos no cadastro de cada produto.
                    Sem eles, o sistema usa o mínimo geral e calcula o ideal pelo consumo. Marque o que vai comprar, ajuste a quantidade e escolha o fornecedor.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <Input label="Cobrir quantos dias" type="number" min="1" max="365" value={dias} onChange={(e) => setDias(Number(e.target.value) || 30)}
                        hint="Só para itens sem estoque ideal" />
                    <Input label="Consumo dos últimos (dias)" type="number" min="7" max="365" value={janela} onChange={(e) => setJanela(Number(e.target.value) || 90)} />
                    <Input label="Mínimo geral" type="number" min="0" value={limite} onChange={(e) => setLimite(Number(e.target.value) || 0)}
                        hint="Para itens sem mínimo próprio" />
                    <Button onClick={carregar} loading={carregando}>Calcular</Button>
                </div>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard title="Itens marcados" value={`${selecionadas.length} de ${dados.totalItens}`} description="No estoque mínimo" icon={<IconCart />} tone="amber" />
                <StatCard title="Urgentes" value={dados.linhas.filter((l: any) => l.urgente).length} description="Zerados ou acabam em menos de 7 dias" icon={<IconAlert />} tone="rose" />
                <StatCard title="Valor da compra" value={brl(totalSelecionado)} description={`${grupos.length} fornecedor(es)`} icon={<IconBox />} tone="emerald" />
            </div>

            <Card>
                <CardHeader title="O que comprar"
                    subtitle={dados.semFornecedor?.length ? `${dados.semFornecedor.length} item(ns) nunca foram comprados — precisam de cotação nova` : undefined}
                    actions={<>
                        <Segmented value={visao} onChange={setVisao} options={[{ value: 'lista', label: 'Lista' }, { value: 'fornecedor', label: 'Por fornecedor' }]} />
                        <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={exportarExcel}>Excel</Button>
                        <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={imprimir}>PDF</Button>
                    </>} />

                {!dados.linhas.length ? <EmptyState title="Nada para comprar agora" description="Nenhum produto chegou ao estoque mínimo." /> : visao === 'lista' ? (
                    <div className="overflow-x-auto">
                        <table className="table-base">
                            <thead>
                                <tr>
                                    <th className="w-8">
                                        <input type="checkbox" aria-label="Marcar todos os itens" className="h-4 w-4 accent-primary-600"
                                            checked={marcados.size === dados.linhas.length} onChange={(e) => marcarTodos(e.target.checked)} />
                                    </th>
                                    <th>Produto</th><th className="!text-right">Disponível</th><th className="!text-right">Mínimo</th><th className="!text-right">Ideal</th>
                                    <th className="!text-right">Dura</th><th className="!text-right">Comprar</th><th>Comprar de</th><th className="!text-right">Valor</th>
                                </tr>
                            </thead>
                            <tbody>
                                {dados.linhas.map((l: any) => (
                                    <tr key={l.productId} className={cn(l.urgente && 'bg-rose-50/60', !marcados.has(l.productId) && 'opacity-50')}>
                                        <td><input type="checkbox" aria-label={`Comprar ${l.name}`} className="h-4 w-4 accent-primary-600"
                                            checked={marcados.has(l.productId)} onChange={() => alternar(l.productId)} /></td>
                                        <td>
                                            <div className="flex items-center gap-2">
                                                <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-gray-200 bg-white">{l.thumbUrl && <img src={l.thumbUrl} alt="" loading="lazy" className="h-full w-full object-contain" />}</div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-gray-900 break-words">{l.name} {l.urgente && <Badge variant="danger">Urgente</Badge>}</p>
                                                    <p className="text-xs text-gray-500">{l.category} · {l.consumoNoPeriodo} em {janela}d ({l.consumoDiario}/dia)</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="text-right whitespace-nowrap">{l.disponivel} <span className="text-xs text-gray-500">{l.unit}</span></td>
                                        <td className="text-right">{l.estoqueMinimo}{!l.minimoProprio && <span className="block text-[10px] text-gray-400">geral</span>}</td>
                                        <td className="text-right">{l.estoqueIdeal}{!l.idealProprio && <span className="block text-[10px] text-gray-400">calculado</span>}</td>
                                        <td className="text-right whitespace-nowrap">{l.diasRestantes == null ? '—' : `${l.diasRestantes} d`}</td>
                                        <td className="text-right">
                                            <input type="number" min="0" aria-label={`Quantidade de ${l.name}`} className="field !w-20 !py-1 text-right font-bold"
                                                value={qtd(l)} onChange={(e) => setQuantidades({ ...quantidades, [l.productId]: Math.max(0, Number(e.target.value) || 0) })} />
                                        </td>
                                        <td>
                                            {l.fornecedores?.length ? (
                                                <select className="field !w-auto !py-1 text-xs" aria-label={`Fornecedor de ${l.name}`}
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
                ) : (
                    <div className="space-y-4 p-4">
                        {!grupos.length ? <EmptyState title="Nenhum item marcado" description="Marque os itens na aba Lista." /> : grupos.map((g) => (
                            <div key={g.supplierId} className="rounded-2xl border border-gray-200">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
                                    <p className="flex items-center gap-2 font-bold text-gray-900">
                                        <IconTruck className="h-4 w-4 text-gray-500" />{g.nome}
                                        <Badge variant="secondary">{g.itens.length} item(ns)</Badge>
                                    </p>
                                    <p className="font-black text-primary-700">{brl(g.total)}</p>
                                </div>
                                <table className="table-base">
                                    <thead><tr><th>Produto</th><th className="!text-right">Comprar</th><th className="!text-right">Último preço</th><th className="!text-right">Valor</th><th>Última compra</th></tr></thead>
                                    <tbody>
                                        {g.itens.map((l: any) => {
                                            const f = (l.fornecedores || []).find((x: any) => x.supplierId === escolha[l.productId]);
                                            return (
                                                <tr key={l.productId}>
                                                    <td className="font-semibold">{l.name}<span className="block text-xs font-normal text-gray-500">{l.category}</span></td>
                                                    <td className="text-right whitespace-nowrap">{qtd(l)} <span className="text-xs text-gray-500">{l.unit}</span></td>
                                                    <td className="text-right">{f ? brl(f.ultimoPreco) : '—'}</td>
                                                    <td className="text-right font-semibold">{brl(qtd(l) * precoDe(l))}</td>
                                                    <td className="text-xs text-gray-600">{f ? dateBR(f.ultimaCompra) : '—'}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ))}
                    </div>
                )}
            </Card>
        </div>
    );
};
