import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { IconMapPin, IconArrowUp, IconArrowDown, IconCheck } from './ui/Icons';
import { saveSupplierLocation } from '../lib/api';
import { brl } from '../lib/format';
import { cn } from './ui/cn';
import {
    Parada, Origem, linksGoogleMaps, linkWaze, linkMapaEmbutido, linkGoogleMapsLugar, ordenarParadas, roteiroEmTexto, temLugar, lerCoordenada, lugar,
} from '../lib/roteiro';

export interface GrupoCompra { supplierId: string; nome: string; itens: number; total: number }
export type Locais = Record<string, { address: string; latitude: number | null; longitude: number | null; phone?: string }>;

const botao = (primario: boolean) => cn(
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
    primario ? 'bg-primary-600 text-white hover:bg-primary-700 shadow-sm' : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
);

/**
 * Roteiro do comprador ao lado da lista de compras: uma parada por fornecedor escolhido,
 * com o trajeto colégio → lojas → colégio para abrir no Google Maps (rota completa) ou no Waze (loja a loja).
 */
export const RoteiroCompras: React.FC<{ grupos: GrupoCompra[]; locais: Locais; origem: string }> = ({ grupos, locais, origem }) => {
    const [salvos, setSalvos] = useState<Locais>({});          // endereços acabados de gravar aqui
    const [voltar, setVoltar] = useState(true);
    const [ordem, setOrdem] = useState<string[]>([]);
    const [feitas, setFeitas] = useState<Set<string>>(new Set());
    const [editando, setEditando] = useState<Record<string, string>>({});
    const [gravando, setGravando] = useState('');
    const [mapa, setMapa] = useState(false);

    const origemObj: Origem = useMemo(() => ({ endereco: origem, ...(lerCoordenada(origem) || {}) }), [origem]);

    const paradas: Parada[] = useMemo(() => grupos.filter((g) => g.supplierId !== 'sem').map((g) => {
        const l = salvos[g.supplierId] || locais[g.supplierId];
        return { id: g.supplierId, nome: g.nome, endereco: l?.address || '', latitude: l?.latitude ?? lerCoordenada(l?.address)?.latitude ?? null, longitude: l?.longitude ?? lerCoordenada(l?.address)?.longitude ?? null, itens: g.itens, total: g.total };
    }), [grupos, locais, salvos]);
    const semFornecedor = grupos.find((g) => g.supplierId === 'sem');

    // Ordem inicial: pela proximidade se houver coordenadas; senão a maior compra primeiro. Depois o comprador reordena.
    const idsKey = paradas.map((p) => p.id).sort().join('|');
    useEffect(() => {
        setOrdem((atual) => {
            const ids = paradas.map((p) => p.id);
            const mantidos = atual.filter((id) => ids.includes(id));
            const novos = ordenarParadas(origemObj, paradas.filter((p) => !mantidos.includes(p.id))).map((p) => p.id);
            return [...mantidos, ...novos];
        });
    }, [idsKey]); // eslint-disable-line

    const ordenadas = useMemo(() => ordem.map((id) => paradas.find((p) => p.id === id)).filter(Boolean) as Parada[], [ordem, paradas]);
    const roteaveis = ordenadas.filter(temLugar);
    const faltam = ordenadas.filter((p) => !temLugar(p));
    const pendentes = roteaveis.filter((p) => !feitas.has(p.id));
    const trechos = useMemo(() => linksGoogleMaps(origemObj, pendentes, { voltar }), [origemObj, pendentes, voltar]);
    const embutido = useMemo(() => (mapa ? linkMapaEmbutido(origemObj, pendentes, voltar) : ''), [mapa, origemObj, pendentes, voltar]);
    const proxima = pendentes[0];

    const mover = (id: string, delta: number) => setOrdem((o) => {
        const i = o.indexOf(id); const j = i + delta; if (i < 0 || j < 0 || j >= o.length) return o;
        const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; return n;
    });
    const alternarFeita = (id: string) => setFeitas((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); return n; });

    const gravar = async (p: Parada) => {
        const texto = (editando[p.id] || '').trim();
        if (texto.length < 5) { toast.error('Digite o endereço completo (rua, número, bairro, cidade).'); return; }
        setGravando(p.id);
        try {
            const c = lerCoordenada(texto);
            await saveSupplierLocation(p.id, { address: texto, ...(c ? { latitude: c.latitude, longitude: c.longitude } : {}) });
            setSalvos((s) => ({ ...s, [p.id]: { address: texto, latitude: c?.latitude ?? null, longitude: c?.longitude ?? null } }));
            setEditando((e) => { const n = { ...e }; delete n[p.id]; return n; });
            toast.success('Endereço guardado no cadastro do fornecedor.');
        } catch (e: any) { toast.error(e.message); } finally { setGravando(''); }
    };

    const copiar = async () => {
        try { await navigator.clipboard.writeText(roteiroEmTexto(origemObj, roteaveis, voltar)); toast.success('Roteiro copiado — cole no WhatsApp.'); }
        catch { toast.error('Não foi possível copiar neste navegador.'); }
    };

    return (
        <Card data-testid="roteiro-compras">
            <CardHeader title={<span className="inline-flex items-center gap-2"><IconMapPin className="h-4 w-4 text-primary-600" /> Roteiro de compras</span>}
                subtitle="Trajeto do comprador pelas lojas dos itens marcados" />
            <div className="space-y-4 p-4 text-sm">
                {!ordenadas.length && !semFornecedor ? (
                    <p className="rounded-xl border border-dashed border-gray-300 p-4 text-center text-gray-500">
                        Marque itens na lista: cada fornecedor escolhido vira uma parada do roteiro.
                    </p>
                ) : (
                    <>
                        <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                            <p><b className="text-gray-800">Saída:</b> {origem || '—'}</p>
                            <label className="mt-2 flex items-center gap-2">
                                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={voltar} onChange={(e) => setVoltar(e.target.checked)} data-testid="roteiro-voltar" />
                                Voltar ao colégio no fim
                            </label>
                        </div>

                        <ol className="space-y-2" data-testid="roteiro-paradas">
                            {ordenadas.map((p, i) => {
                                const feita = feitas.has(p.id);
                                const pronta = temLugar(p);
                                return (
                                    <li key={p.id} className={cn('rounded-xl border p-3', feita ? 'border-emerald-200 bg-emerald-50/60' : pronta ? 'border-gray-200' : 'border-amber-300 bg-amber-50/60')}>
                                        <div className="flex items-start gap-2">
                                            <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black', feita ? 'bg-emerald-600 text-white' : 'bg-primary-600 text-white')}>
                                                {feita ? <IconCheck className="h-3.5 w-3.5" /> : i + 1}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className={cn('font-bold text-gray-900 break-words', feita && 'line-through opacity-60')}>{p.nome}</p>
                                                <p className="text-xs text-gray-500">{p.itens} item(ns) · {brl(p.total || 0)}</p>
                                                {pronta && <p className="mt-0.5 text-xs text-gray-600 break-words">📍 {p.endereco || lugar(p)}</p>}
                                            </div>
                                            <div className="flex shrink-0 flex-col">
                                                <button type="button" aria-label={`Subir ${p.nome}`} disabled={i === 0} onClick={() => mover(p.id, -1)} className="rounded p-0.5 text-gray-400 hover:text-gray-800 disabled:opacity-30"><IconArrowUp className="h-4 w-4" /></button>
                                                <button type="button" aria-label={`Descer ${p.nome}`} disabled={i === ordenadas.length - 1} onClick={() => mover(p.id, 1)} className="rounded p-0.5 text-gray-400 hover:text-gray-800 disabled:opacity-30"><IconArrowDown className="h-4 w-4" /></button>
                                            </div>
                                        </div>
                                        {pronta ? (
                                            <div className="mt-2 flex flex-wrap items-center gap-2 pl-8">
                                                <a className={botao(false)} href={linkGoogleMapsLugar(lugar(p))} target="_blank" rel="noreferrer">Maps</a>
                                                <a className={botao(false)} href={linkWaze(p)} target="_blank" rel="noreferrer">Waze</a>
                                                <label className="ml-auto flex items-center gap-1.5 text-xs text-gray-600">
                                                    <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={feita} onChange={() => alternarFeita(p.id)} /> já passei aqui
                                                </label>
                                            </div>
                                        ) : (
                                            <div className="mt-2 space-y-1.5 pl-8">
                                                <p className="text-xs font-semibold text-amber-800">Sem endereço — fica fora do trajeto até você informar.</p>
                                                <div className="flex gap-2">
                                                    <input className="field !py-1 text-xs" aria-label={`Endereço de ${p.nome}`} placeholder="Rua, número, bairro, cidade"
                                                        value={editando[p.id] || ''} onChange={(e) => setEditando({ ...editando, [p.id]: e.target.value })}
                                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); gravar(p); } }} />
                                                    <Button size="sm" loading={gravando === p.id} onClick={() => gravar(p)}>Salvar</Button>
                                                </div>
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>

                        {semFornecedor && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                                <b>{semFornecedor.itens} item(ns) sem fornecedor</b> ficam fora do roteiro: nunca foram comprados e precisam de cotação. Quando escolher a loja, eles entram aqui.
                            </p>
                        )}

                        {roteaveis.length > 0 && (
                            <div className="space-y-2 border-t border-gray-100 pt-3">
                                {pendentes.length === 0 ? (
                                    <p className="text-center text-xs font-semibold text-emerald-700">Todas as paradas foram feitas. Boa compra! 🎉</p>
                                ) : (
                                    <>
                                        {trechos.map((t, i) => (
                                            <a key={t.url} href={t.url} target="_blank" rel="noreferrer" data-testid="abrir-google-maps"
                                                className={cn(botao(true), 'w-full !py-2 text-sm')}>
                                                <IconMapPin className="h-4 w-4" />
                                                {trechos.length === 1 ? 'Abrir roteiro no Google Maps' : `Google Maps — trecho ${i + 1} (lojas ${t.de}–${t.ate})`}
                                            </a>
                                        ))}
                                        {proxima && (
                                            <a href={linkWaze(proxima)} target="_blank" rel="noreferrer" data-testid="abrir-waze" className={cn(botao(false), 'w-full !py-2 text-sm')}>
                                                Waze — ir para {proxima.nome}
                                            </a>
                                        )}
                                        {pendentes.length > 1 && <p className="text-[11px] text-gray-500">O Waze guia uma loja por vez: marque "já passei aqui" e abra a próxima.</p>}
                                    </>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" variant="outline" onClick={copiar}>Copiar roteiro (WhatsApp)</Button>
                                    <Button size="sm" variant="outline" onClick={() => setMapa((m) => !m)}>{mapa ? 'Esconder mapa' : 'Ver mapa aqui'}</Button>
                                </div>
                                {mapa && (embutido ? (
                                    <div className="overflow-hidden rounded-xl border border-gray-200">
                                        <iframe title="Mapa do roteiro de compras" src={embutido} className="h-72 w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                                    </div>
                                ) : null)}
                            </div>
                        )}
                        {faltam.length > 0 && roteaveis.length > 0 && <Badge variant="warning">{faltam.length} loja(s) sem endereço fora do trajeto</Badge>}
                    </>
                )}
            </div>
        </Card>
    );
};
