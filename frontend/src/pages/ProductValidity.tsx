import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PageHeader, EmptyState, Segmented, StatCard, useDebounced } from '../components/ui/Common';
import { IconBox, IconSearch, IconPlus } from '../components/ui/Icons';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../lib/permissions';
import { closeLot, createLot, listLots, Lot } from '../lib/api';
import { dateBR, normalize } from '../lib/format';

const prazoTexto = (d: number) => (d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? 'vence hoje' : `vence em ${d} dia(s)`);

/** Validades: o que precisa ser usado primeiro. O saldo de cada lote sai do estoque atual. */
const ProductValidity: React.FC = () => {
    const { products } = useData();
    const { user } = useAuth();
    const podeLancar = hasPermission(user as any, PERMISSIONS.ENTRY_WRITE as any);
    const [lista, setLista] = useState<Lot[] | null>(null);
    const [erro, setErro] = useState('');
    const [aba, setAba] = useState<'atencao' | 'todos' | 'usados'>('atencao');
    const [busca, setBusca] = useState('');
    const [novo, setNovo] = useState(false);
    const [productId, setProductId] = useState('');
    const [validade, setValidade] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [codigo, setCodigo] = useState('');
    const [retirando, setRetirando] = useState<Lot | null>(null);
    const [motivo, setMotivo] = useState('');
    const [salvando, setSalvando] = useState(false);
    const q = useDebounced(normalize(busca), 150);

    const carregar = useCallback(async () => { try { setLista(await listLots()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const comSaldo = (lista || []).filter((l) => l.remaining > 0);
    const filtrada = useMemo(() => (lista || []).filter((l) =>
        (aba === 'usados' ? l.remaining <= 0 : l.remaining > 0 && (aba === 'todos' || l.state !== 'ok')) &&
        (!q || normalize(`${l.productName} ${l.lotCode || ''}`).includes(q))), [lista, aba, q]);

    const produto = products.find((p) => p.id === productId);
    const salvar = async () => {
        setSalvando(true);
        try {
            await createLot({ productId, expiryDate: validade, quantity: Number(quantidade.replace(',', '.')), lotCode: codigo });
            toast.success('Validade registrada.'); setNovo(false); await carregar();
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    const retirar = async () => {
        if (!retirando) return;
        setSalvando(true);
        try { await closeLot(retirando.id, motivo.trim()); toast.success('Lote retirado do controle.'); setRetirando(null); await carregar(); }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    const abrirNovo = () => { setNovo(true); setProductId(''); setValidade(''); setQuantidade(''); setCodigo(''); };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Validades" subtitle="Limpeza, primeiros socorros e alimentos: use primeiro o que vence primeiro." icon={<IconBox />}
                actions={podeLancar ? <Button icon={<IconPlus className="h-4 w-4" />} onClick={abrirNovo}>Registrar validade</Button> : undefined} />

            <div className="grid grid-cols-2 gap-3">
                <StatCard title="Vencidos no estoque" value={comSaldo.filter((l) => l.state === 'vencido').length} description="separar e descartar" tone="rose" icon={<IconBox />} />
                <StatCard title="Vencem em 30 dias" value={comSaldo.filter((l) => l.state === 'vencendo').length} description="usar primeiro" tone="amber" icon={<IconBox />} />
            </div>

            <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Input containerClassName="flex-1" placeholder="Buscar produto ou lote..." value={busca} onChange={(e) => setBusca(e.target.value)} icon={<IconSearch />} />
                    <Segmented value={aba} onChange={setAba} options={[{ value: 'atencao', label: 'Atenção' }, { value: 'todos', label: 'Em estoque' }, { value: 'usados', label: 'Já usados' }]} />
                </div>
            </Card>

            {lista === null ? <Card className="p-6 text-sm text-gray-500">Carregando…</Card> : !filtrada.length ? (
                <Card><EmptyState title={aba === 'atencao' ? 'Nada vencendo nos próximos 30 dias' : 'Nenhum lote aqui'} description="Informe a validade ao dar entrada na nota ou pelo botão Registrar validade." /></Card>
            ) : (
                <Card className="overflow-x-auto">
                    <table className="table-base">
                        <thead><tr><th>Produto</th><th>Validade</th><th className="!text-right">Resta</th><th /></tr></thead>
                        <tbody>
                            {filtrada.map((l) => (
                                <tr key={l.id}>
                                    <td><p className="font-medium text-gray-900">{l.productName}</p>{l.lotCode && <p className="text-xs text-gray-500">Lote {l.lotCode}</p>}</td>
                                    <td><p>{dateBR(l.expiryDate, { timeZone: 'UTC' })}</p><Badge variant={l.state === 'vencido' ? 'danger' : l.state === 'vencendo' ? 'warning' : 'secondary'}>{prazoTexto(l.days)}</Badge></td>
                                    <td className="text-right">{l.remaining} {l.unit}<p className="text-xs text-gray-500">de {l.quantity}</p></td>
                                    <td className="text-right">{podeLancar && <Button variant="ghost" onClick={() => { setRetirando(l); setMotivo(''); }}>Retirar</Button>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
            <p className="text-xs text-gray-500">O que resta de cada lote é calculado pelo estoque atual, considerando que sai primeiro o que vence primeiro. Organize a prateleira nessa ordem.</p>

            <Modal isOpen={novo} onClose={() => setNovo(false)} size="sm" title="Registrar validade"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNovo(false)}>Cancelar</Button><Button loading={salvando} disabled={!productId || !validade || !quantidade} onClick={salvar}>Salvar</Button></div>}>
                <div className="space-y-3">
                    <SearchSelect label="Produto" required value={productId} onChange={setProductId} options={products.filter((p) => p.isActive !== false).map((p) => ({ value: p.id, label: p.name }))} placeholder="Buscar produto..." emptyText="Nenhum produto encontrado." />
                    <Input label="Validade" type="date" required value={validade} onChange={(e) => setValidade(e.target.value)} />
                    <Input label={`Quantidade desse lote${produto ? ` (${produto.unit})` : ''}`} inputMode="decimal" required value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
                    <Input label="Código do lote (opcional)" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
                </div>
            </Modal>

            <Modal isOpen={!!retirando} onClose={() => setRetirando(null)} size="sm" title="Retirar do controle?"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRetirando(null)}>Voltar</Button><Button variant="danger" loading={salvando} disabled={motivo.trim().length < 3} onClick={retirar}>Retirar</Button></div>}>
                <p className="mb-3 text-sm text-gray-600"><b>{retirando?.productName}</b>, validade {retirando && dateBR(retirando.expiryDate, { timeZone: 'UTC' })}. Isto <b>não mexe no estoque</b>: se o material foi descartado, ajuste o saldo pela contagem de inventário.</p>
                <Input label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: descartado por estar vencido" />
            </Modal>
        </div>
    );
};

export default ProductValidity;
