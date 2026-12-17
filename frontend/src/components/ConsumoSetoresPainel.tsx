import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { brl } from '../lib/format';
import { Spinner } from './ui/Common';
import { cn } from './ui/cn';

interface Item { productId: string; nome: string; unidade: string; quantidade: number; valor: number }
interface LinhaSetor { setorId: string; setor: string; pedidos: number; consumoDireto: number; valor: number; percentual: number; produtos: number; itens: Item[] }
interface Resposta { linhas: LinhaSetor[]; total: number }

const qtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 });

/** Consumo por setor já na tela: barras proporcionais e, ao abrir um setor, os produtos que mais pesaram. */
export const ConsumoSetoresPainel: React.FC<{ inicio: Date; fim: Date; categoria: string }> = ({ inicio, fim, categoria }) => {
    const [dados, setDados] = useState<Resposta | null>(null);
    const [erro, setErro] = useState('');
    const [aberto, setAberto] = useState<string | null>(null);
    const chave = `${inicio.getTime()}|${fim.getTime()}|${categoria}`;

    useEffect(() => {
        let vivo = true;
        setErro('');
        const t = setTimeout(async () => {
            try {
                const qs = `start=${encodeURIComponent(inicio.toISOString())}&end=${encodeURIComponent(fim.toISOString())}${categoria !== 'all' ? `&category=${categoria}` : ''}`;
                const r = await apiFetch(`/reports/sector-consumption?${qs}`);
                if (vivo) setDados(r);
            } catch (e: any) { if (vivo) { setErro(e.message || 'Não foi possível carregar.'); setDados(null); } }
        }, 250);
        return () => { vivo = false; clearTimeout(t); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chave]);

    if (erro) return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{erro}</p>;
    if (!dados) return <Spinner label="Calculando consumo por setor..." />;
    if (!dados.linhas.length) return <p className="rounded-lg bg-gray-50 px-3 py-6 text-center text-sm text-gray-500">Nenhum consumo registrado neste período.</p>;
    const maior = Math.max(...dados.linhas.map((l) => l.valor), 1);

    return (
        <div className="space-y-2" data-testid="consumo-setores">
            <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-bold text-gray-800">Prévia do período</h3>
                <p className="text-sm text-gray-600">Total consumido: <strong className="text-gray-900">{brl(dados.total)}</strong></p>
            </div>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200/80">
                {dados.linhas.map((l) => {
                    const abre = aberto === l.setorId;
                    return (
                        <li key={l.setorId || l.setor}>
                            <button type="button" onClick={() => setAberto(abre ? null : l.setorId)} aria-expanded={abre}
                                className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50/70">
                                <span className="w-40 shrink-0 truncate text-sm font-semibold text-gray-900 sm:w-56" title={l.setor}>{l.setor}</span>
                                <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                                    <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary-400 to-primary-600 transition-all duration-700" style={{ width: `${Math.max(2, (l.valor / maior) * 100)}%` }} />
                                </span>
                                <span className="w-24 shrink-0 text-right text-sm font-bold tabular-nums text-gray-900">{brl(l.valor)}</span>
                                <span className="w-12 shrink-0 text-right text-xs tabular-nums text-gray-500">{l.percentual.toFixed(1)}%</span>
                                <span aria-hidden="true" className={cn('text-gray-400 transition-transform', abre && 'rotate-90')}>›</span>
                            </button>
                            {abre && (
                                <div className="bg-gray-50/60 px-3 pb-3 pt-1">
                                    <p className="mb-1.5 text-xs text-gray-500">
                                        {l.pedidos} pedido(s){l.consumoDireto ? ` · ${l.consumoDireto} nota(s) de uso e consumo` : ''} · {l.produtos} produto(s) diferente(s)
                                        {l.produtos > l.itens.length ? ` (mostrando os ${l.itens.length} de maior valor)` : ''}
                                    </p>
                                    <table className="w-full text-sm">
                                        <tbody>
                                            {l.itens.map((i) => (
                                                <tr key={i.productId} className="border-t border-gray-100">
                                                    <td className="py-1 pr-2 text-gray-800">{i.nome}</td>
                                                    <td className="py-1 pr-2 text-right tabular-nums text-gray-600 whitespace-nowrap">{qtd(i.quantidade)} {i.unidade}</td>
                                                    <td className="py-1 text-right tabular-nums font-semibold text-gray-900 whitespace-nowrap">{brl(i.valor)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};
