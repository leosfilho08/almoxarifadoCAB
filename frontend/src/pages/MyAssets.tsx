import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { PageHeader, EmptyState, Segmented, useDebounced } from '../components/ui/Common';
import { IconBuilding, IconSearch, IconRefresh } from '../components/ui/Icons';
import { CategoryBadge, CategoryIcon } from '../components/PatrimonyCategory';
import { MoveAssetModal } from '../components/MoveAssetModal';
import { AssetDetailModal } from '../components/AssetDetailModal';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { useAuth } from '../context/AuthContext';
import { getMyAssets, listMyMovements, requestAssetMove, cancelAssetMove, MyAssetsData } from '../lib/api';
import { categoriaDoBem, CATEGORIAS } from '../lib/patrimonyCategory';
import { normalize, refId, refName, dateTimeBR } from '../lib/format';
import { PERMISSIONS, hasPermission } from '../lib/permissions';

const statusVariant = (s: string) => (s === 'Ativo' ? 'success' : s === 'Manutenção' ? 'warning' : s === 'Baixado' ? 'danger' : 'secondary');
const movVariant = (s: string) => (s === 'Pendente' ? 'warning' : s === 'Autorizado' ? 'success' : s === 'Negado' ? 'danger' : 'secondary');

/**
 * "Meus bens": os bens dos setores sob responsabilidade do usuário, com busca, categoria com ícone
 * e pedido de movimentação (setor/sala). Pensada para o celular: cartões grandes, ação à vista.
 */
const MyAssets: React.FC = () => {
    const { user } = useAuth();
    const confirmar = useConfirm();
    const gestao = hasPermission(user as any, PERMISSIONS.PATRIMONY_WRITE as any);
    const [dados, setDados] = useState<MyAssetsData | null>(null);
    const [pedidos, setPedidos] = useState<any[]>([]);
    const [erro, setErro] = useState('');
    const [busca, setBusca] = useState('');
    const [categoria, setCategoria] = useState('all');
    const [aba, setAba] = useState<'bens' | 'pedidos'>('bens');
    const [alvo, setAlvo] = useState<any>(null);
    const [ficha, setFicha] = useState<any>(null);
    const q = useDebounced(normalize(busca), 150);

    const carregar = useCallback(async () => {
        try {
            const [d, p] = await Promise.all([getMyAssets(), listMyMovements()]);
            setDados(d); setPedidos(p); setErro('');
        } catch (e: any) { setErro(e.message || 'Não foi possível carregar seus bens.'); }
    }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const bens = dados?.bens || [];
    const indexados = useMemo(() => bens.map((b) => ({ b, cat: categoriaDoBem(b), texto: normalize(`${b.tagNumber} ${b.name} ${b.description || ''} ${refName(b.location, '')} ${refName(b.sector, '')} ${b.classification || ''}`) })), [bens]);
    const categoriasPresentes = useMemo(() => {
        const m = new Map<string, number>();
        indexados.forEach(({ cat }) => m.set(cat.key, (m.get(cat.key) || 0) + 1));
        return CATEGORIAS.filter((c) => m.has(c.key)).map((c) => ({ ...c, total: m.get(c.key)! }));
    }, [indexados]);
    const filtrados = useMemo(() => indexados.filter(({ cat, texto }) => (categoria === 'all' || cat.key === categoria) && (!q || texto.includes(q))), [indexados, categoria, q]);
    const pendentes = pedidos.filter((p) => p.status === 'Pendente');
    const pendentePorBem = useMemo(() => new Map(pendentes.map((p) => [refId(p.patrimonyId), p])), [pendentes]);

    const enviar = async (d: { destinationSector: string; destinationLocation?: string; reason: string }) => {
        const r = await requestAssetMove({ patrimonyId: alvo.id, ...d });
        toast.success(r.status === 'Autorizado' ? 'Bem movimentado.' : 'Pedido enviado para a gestão do patrimônio.');
        await carregar();
    };
    const cancelar = async (p: any) => {
        if (!(await confirmar({ title: 'Cancelar pedido', message: 'Cancelar este pedido de movimentação?', confirmLabel: 'Cancelar pedido' }))) return;
        try { await cancelAssetMove(p.id); toast.success('Pedido cancelado.'); await carregar(); } catch (e: any) { toast.error(e.message); }
    };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;
    if (!dados) return <div className="flex justify-center py-20"><div className="h-9 w-9 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>;

    return (
        <div className="space-y-5">
            <PageHeader title="Meus bens" subtitle={gestao ? 'Todos os bens patrimoniais.' : 'Bens dos setores sob a sua responsabilidade. Mudou de sala ou de setor? Movimente o bem por aqui.'} icon={<IconBuilding />}
                actions={<Segmented value={aba} onChange={setAba} options={[{ value: 'bens', label: `Bens (${bens.length})` }, { value: 'pedidos', label: `Pedidos${pendentes.length ? ` (${pendentes.length})` : ''}` }]} />} />

            {aba === 'bens' && (
                <>
                    {bens.length === 0 ? (
                        <Card><EmptyState title="Nenhum bem vinculado a você" description="Peça à gestão do patrimônio para vincular o seu usuário ao(s) setor(es) pelo qual você responde (Administração › Usuários)." /></Card>
                    ) : (
                        <>
                            <Card className="space-y-3 p-4">
                                <Input placeholder="Buscar por etiqueta, nome ou sala..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                                <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
                                    <button onClick={() => setCategoria('all')} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${categoria === 'all' ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>Todas ({bens.length})</button>
                                    {categoriasPresentes.map((c) => (
                                        <button key={c.key} onClick={() => setCategoria(categoria === c.key ? 'all' : c.key)} data-testid={`filtro-${c.key}`}
                                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold"
                                            style={categoria === c.key ? { color: '#fff', background: c.color, borderColor: c.color } : { color: c.color, borderColor: `${c.color}55`, background: `${c.color}12` }}>
                                            <CategoryIcon cat={c} className="h-3.5 w-3.5" />{c.label} ({c.total})
                                        </button>
                                    ))}
                                </div>
                            </Card>
                            {filtrados.length === 0 ? <Card><EmptyState title="Nenhum bem encontrado" description="Ajuste a busca ou a categoria." /></Card> : (
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="lista-bens">
                                    {filtrados.slice(0, 200).map(({ b, cat }) => {
                                        const pend = pendentePorBem.get(b.id);
                                        return (
                                            <Card key={b.id} className="flex flex-col gap-3 p-4" >
                                                <div className="flex items-start gap-3">
                                                    {b.photo?.thumbUrl
                                                        ? <img src={b.photo.thumbUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" loading="lazy" />
                                                        : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ color: cat.color, background: `${cat.color}1f` }} title={cat.label}><CategoryIcon cat={cat} className="h-6 w-6" /></div>}
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center justify-between gap-2"><span className="font-mono text-sm font-black text-gray-900">#{b.tagNumber}</span><Badge variant={statusVariant(b.status) as any}>{b.status}</Badge></div>
                                                        <p className="font-semibold text-gray-900 break-words">{b.name}</p>
                                                        <p className="text-xs text-gray-500">{cat.label}{b.quantity > 1 ? ` · ${b.quantity} un.` : ''}</p>
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2 border-t border-gray-100 pt-2 text-sm">
                                                    <div><p className="text-[10px] font-bold uppercase text-gray-400">Setor</p><p className="text-gray-800 break-words">{refName(b.sector, '—')}</p></div>
                                                    <div><p className="text-[10px] font-bold uppercase text-gray-400">Local</p><p className="text-gray-800 break-words">{refName(b.location, 'Sem local')}</p></div>
                                                </div>
                                                {pend ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Pedido de movimentação aguardando autorização</p>
                                                    : b.status === 'Baixado' ? null
                                                    : <Button variant="outline" icon={<IconRefresh className="h-4 w-4" />} onClick={() => setAlvo(b)} className="w-full">Movimentar</Button>}
                                                <Button variant="ghost" onClick={() => setFicha(b)} className="w-full" data-testid="abrir-ficha">Histórico e defeitos</Button>
                                            </Card>
                                        );
                                    })}
                                </div>
                            )}
                            {filtrados.length > 200 && <p className="text-center text-xs text-gray-500">Mostrando 200 de {filtrados.length}. Use a busca para afinar.</p>}
                        </>
                    )}
                </>
            )}

            {aba === 'pedidos' && (
                pedidos.length === 0 ? <Card><EmptyState title="Nenhum pedido ainda" description="Os pedidos de movimentação dos seus bens aparecem aqui, com a situação de cada um." /></Card> : (
                    <div className="space-y-3" data-testid="lista-pedidos">
                        {pedidos.map((p) => (
                            <Card key={p.id} className="space-y-2 p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0"><p className="font-semibold text-gray-900 break-words">#{p.patrimonyId?.tagNumber} · {p.patrimonyId?.name || 'Bem removido'}</p><p className="text-xs text-gray-500">{dateTimeBR(p.createdAt)} · por {p.requestedBy?.name || '—'}</p></div>
                                    <Badge variant={movVariant(p.status) as any}>{p.status}</Badge>
                                </div>
                                <p className="text-sm text-gray-700">{refName(p.originSector, '—')}{p.originLocation ? ` / ${refName(p.originLocation)}` : ''} <span className="text-gray-400">→</span> <b>{refName(p.destinationSector, '—')}{p.destinationLocation ? ` / ${refName(p.destinationLocation)}` : ''}</b></p>
                                {p.reason && <p className="text-xs italic text-gray-500">“{p.reason}”</p>}
                                {p.status === 'Pendente' && refId(p.requestedBy) === (user as any)?.id && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => cancelar(p)}>Cancelar pedido</Button>}
                            </Card>
                        ))}
                    </div>
                )
            )}

            <AssetDetailModal bem={ficha} gestao={gestao} onClose={() => setFicha(null)} onChanged={carregar} />
            {alvo && <MoveAssetModal patrimony={alvo} sectors={dados.setores} locations={dados.locais} direto={gestao} isOpen={!!alvo} onClose={() => setAlvo(null)} onSubmit={enviar} />}
        </div>
    );
};

export default MyAssets;
