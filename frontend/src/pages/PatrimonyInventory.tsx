import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchSelect } from '../components/ui/SearchSelect';
import { PageHeader, EmptyState, Segmented } from '../components/ui/Common';
import { IconCheck, IconPlus, IconPrint, IconDownload } from '../components/ui/Icons';
import { CameraScanner } from '../components/CameraScanner';
import { CategoryIcon } from '../components/PatrimonyCategory';
import { useConfirm } from '../components/ui/ConfirmProvider';
import { useData } from '../context/DataContext';
import { listInventories, createInventory, getInventory, scanInventory, markInventory, removeInventoryUnknown, finishInventory, cancelInventory, InventorySummary, InventoryFull, InvItem, ScanResult } from '../lib/api';
import { categoriaDoBem } from '../lib/patrimonyCategory';
import { dateBR, dateTimeBR } from '../lib/format';
import { downloadCSV, printReport } from '../lib/print';

const MSG: Record<ScanResult['resultado'], { texto: (r: ScanResult) => string; cor: string }> = {
    encontrado: { texto: (r) => `✔ ${r.item?.name} (#${r.tag})`, cor: '#047857' },
    repetido: { texto: (r) => `Já lido: #${r.tag}`, cor: '#6b7280' },
    fora_do_lugar: { texto: (r) => `⚠ #${r.tag} ${r.item?.name} está cadastrado em: ${r.item?.fromLocationName || 'sem local'}`, cor: '#b45309' },
    desconhecido: { texto: (r) => `✖ Etiqueta #${r.tag} não existe no cadastro`, cor: '#b91c1c' },
};

const Contador: React.FC<{ n: number; rotulo: string; cor: string }> = ({ n, rotulo, cor }) => (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-center"><p className="text-xl font-black" style={{ color: cor }}>{n}</p><p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{rotulo}</p></div>
);

/** Tela de uma conferência aberta/encerrada: ler plaquetas, ver o que falta e concluir. */
const Conferencia: React.FC<{ id: string; onVoltar: () => void }> = ({ id, onVoltar }) => {
    const confirmar = useConfirm();
    const { refresh } = useData();
    const [inv, setInv] = useState<InventoryFull | null>(null);
    const [erro, setErro] = useState('');
    const [codigo, setCodigo] = useState('');
    const [ultimo, setUltimo] = useState<ScanResult | null>(null);
    const [camera, setCamera] = useState(false);
    const [aba, setAba] = useState<'faltam' | 'encontrados' | 'fora' | 'desconhecidos'>('faltam');
    const [concluindo, setConcluindo] = useState(false);
    const [mover, setMover] = useState<Set<string>>(new Set());
    const [salvando, setSalvando] = useState(false);
    const campo = useRef<HTMLInputElement>(null);
    const fila = useRef<Promise<unknown>>(Promise.resolve());

    const carregar = useCallback(async () => { try { const d = await getInventory(id); setInv(d); setMover(new Set(d.items.filter((i) => !i.expected && i.found).map((i) => i.patrimonyId))); setErro(''); } catch (e: any) { setErro(e.message); } }, [id]);
    useEffect(() => { carregar(); }, [carregar]);

    const aberta = inv?.status === 'Aberta';

    /** Leituras entram em fila: bipar rápido nunca atropela o servidor nem perde código. */
    const ler = (texto: string) => {
        const c = texto.trim(); if (!c) return;
        fila.current = fila.current.then(async () => {
            try {
                const r = await scanInventory(id, c);
                setUltimo(r);
                setInv((atual) => {
                    if (!atual) return atual;
                    const items = [...atual.items]; const i = items.findIndex((x) => x.patrimonyId === r.item?.patrimonyId);
                    if (r.item) { if (i >= 0) items[i] = { ...items[i], ...r.item }; else items.push(r.item); }
                    const unknown = r.resultado === 'desconhecido' && !atual.unknown.some((u) => u.tag.toLowerCase() === r.tag.toLowerCase()) ? [...atual.unknown, { tag: r.tag, at: new Date().toISOString() }] : atual.unknown;
                    return { ...atual, items, unknown, counts: r.counts };
                });
                if (r.resultado === 'fora_do_lugar' && r.item) setMover((m) => new Set(m).add(r.item!.patrimonyId));
            } catch (e: any) { toast.error(e.message); }
        });
    };
    const enviarCampo = () => { ler(codigo); setCodigo(''); campo.current?.focus(); };

    const marcar = async (item: InvItem, achado: boolean) => {
        try { await markInventory(id, item.patrimonyId, achado); await carregar(); } catch (e: any) { toast.error(e.message); }
    };
    const descartar = async (tag: string) => { try { await removeInventoryUnknown(id, tag); await carregar(); } catch (e: any) { toast.error(e.message); } };

    const concluir = async () => {
        setSalvando(true);
        try {
            const r = await finishInventory(id, [...mover].filter((pid) => inv?.items.some((i) => i.patrimonyId === pid && !i.expected && i.found)));
            setInv(r); setConcluindo(false); refresh(['patrimonies']);
            toast.success('Conferência concluída. O histórico dos bens foi atualizado.');
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    const cancelar = async () => {
        if (!(await confirmar({ title: 'Cancelar conferência', message: 'Cancelar esta conferência? O que foi lido será descartado.', confirmLabel: 'Cancelar conferência' }))) return;
        try { await cancelInventory(id); toast.success('Conferência cancelada.'); onVoltar(); } catch (e: any) { toast.error(e.message); }
    };

    const itens = inv?.items || [];
    const listas = useMemo(() => ({
        faltam: itens.filter((i) => i.expected && !i.found),
        encontrados: itens.filter((i) => i.expected && i.found),
        fora: itens.filter((i) => !i.expected && i.found),
    }), [itens]);

    const linhasRelatorio = () => {
        const cab = ['Tombamento', 'Bem', 'Resultado', 'Cadastro dizia', 'Conferido por'];
        const rot: Record<string, string> = { ok: 'Encontrado', nao_localizado: 'NÃO LOCALIZADO', movido: 'Fora do lugar — local atualizado', mantido: 'Fora do lugar — local mantido' };
        const rows = itens.map((i) => [i.tagNumber, i.name, i.resolution ? rot[i.resolution] : (i.found ? (i.expected ? 'Encontrado' : 'Fora do lugar') : 'Faltando'), i.expected ? inv!.locationName : (i.fromLocationName || ''), i.foundByName || '']);
        (inv?.unknown || []).forEach((u) => rows.push([u.tag, '(etiqueta não cadastrada)', 'Desconhecido', '', '']));
        return { cab, rows };
    };

    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={onVoltar}>Voltar</Button>} /></Card>;
    if (!inv) return <div className="flex justify-center py-16"><div className="h-9 w-9 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>;
    const c = inv.counts;
    const pct = c.esperados ? Math.round((c.encontrados / c.esperados) * 100) : 0;

    const linha = (i: InvItem, acao?: React.ReactNode, extra?: React.ReactNode) => {
        const cat = categoriaDoBem({ classification: i.classification, name: i.name });
        return (
            <li key={i.patrimonyId} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ color: cat.color, background: `${cat.color}1f` }} title={cat.label}><CategoryIcon cat={cat} className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-mono text-xs font-black text-gray-900">#{i.tagNumber}</span><span className="block text-sm text-gray-800 break-words">{i.name}</span>{extra}</span>
                {acao}
            </li>
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" onClick={onVoltar}>← Conferências</Button>
                <Badge variant={inv.status === 'Aberta' ? 'warning' : inv.status === 'Concluída' ? 'success' : 'secondary'}>{inv.status}</Badge>
            </div>
            <div>
                <h1 className="text-2xl font-black text-gray-900">{inv.locationName}</h1>
                <p className="text-sm text-gray-500">Conferência iniciada por {inv.startedByName || '—'} em {dateTimeBR(inv.createdAt)}{inv.closedAt ? ` · encerrada em ${dateTimeBR(inv.closedAt)}` : ''}</p>
            </div>

            <div className="h-3 overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} /></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="contadores">
                <Contador n={c.encontrados} rotulo={`de ${c.esperados} encontrados`} cor="#047857" />
                <Contador n={c.faltam} rotulo="faltando" cor="#b91c1c" />
                <Contador n={c.foraDoLugar} rotulo="fora do lugar" cor="#b45309" />
                <Contador n={c.desconhecidos} rotulo="desconhecidos" cor="#6b7280" />
            </div>

            {aberta && (
                <Card className="space-y-3 p-4">
                    <div className="flex gap-2">
                        <Input ref={campo} containerClassName="flex-1" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoFocus inputMode="text"
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enviarCampo(); } }} placeholder="Bipe, digite a etiqueta ou cole o link do QR…" aria-label="Etiqueta" />
                        <Button onClick={enviarCampo} disabled={!codigo.trim()}>OK</Button>
                    </div>
                    <Button className="w-full" variant="outline" onClick={() => setCamera(true)}>Ler QR com a câmera</Button>
                    {ultimo && <p className="rounded-lg px-3 py-2 text-sm font-semibold" style={{ color: MSG[ultimo.resultado].cor, background: `${MSG[ultimo.resultado].cor}14` }} role="status" data-testid="ultima-leitura">{MSG[ultimo.resultado].texto(ultimo)}</p>}
                    <CameraScanner open={camera} onClose={() => setCamera(false)} alvo="qr" continuo title={`Conferindo ${inv.locationName}`} onResult={ler} />
                </Card>
            )}

            <Segmented value={aba} onChange={setAba} options={[
                { value: 'faltam', label: `Faltam (${listas.faltam.length})` }, { value: 'encontrados', label: `Achados (${listas.encontrados.length})` },
                { value: 'fora', label: `Fora (${listas.fora.length})` }, { value: 'desconhecidos', label: `Desconh. (${inv.unknown.length})` }]} />

            <ul className="space-y-2" data-testid="lista-conferencia">
                {aba === 'faltam' && (listas.faltam.length === 0 ? <Card><EmptyState title="Nada faltando" description="Todos os bens esperados nesta sala foram encontrados." /></Card>
                    : listas.faltam.map((i) => linha(i, aberta && <Button size="sm" variant="outline" onClick={() => marcar(i, true)}>Está aqui</Button>, i.resolution === 'nao_localizado' ? <span className="text-xs font-bold text-rose-700">Não localizado</span> : null)))}
                {aba === 'encontrados' && (listas.encontrados.length === 0 ? <Card><EmptyState title="Nenhum encontrado ainda" /></Card>
                    : listas.encontrados.map((i) => linha(i, aberta && <Button size="sm" variant="ghost" onClick={() => marcar(i, false)}>Desfazer</Button>)))}
                {aba === 'fora' && (listas.fora.length === 0 ? <Card><EmptyState title="Nenhum bem fora do lugar" description="Bens achados aqui, mas cadastrados em outra sala, aparecem nesta lista." /></Card>
                    : listas.fora.map((i) => linha(i, aberta && <Button size="sm" variant="ghost" onClick={() => marcar(i, false)}>Remover</Button>, <span className="block text-xs text-amber-700">Cadastro diz: {i.fromLocationName || 'sem local'}{i.fromSectorName ? ` (${i.fromSectorName})` : ''}{i.resolution === 'movido' ? ' — local atualizado' : i.resolution === 'mantido' ? ' — local mantido' : ''}</span>)))}
                {aba === 'desconhecidos' && (inv.unknown.length === 0 ? <Card><EmptyState title="Nenhuma etiqueta desconhecida" /></Card>
                    : inv.unknown.map((u) => <li key={u.tag} className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-3"><span className="font-mono text-sm font-bold">#{u.tag} <span className="font-sans text-xs font-normal text-gray-500">não está no cadastro</span></span>{aberta && <Button size="sm" variant="ghost" onClick={() => descartar(u.tag)}>Descartar</Button>}</li>))}
            </ul>

            <div className="flex flex-wrap gap-2 border-t border-gray-200 pt-4">
                {aberta ? (<><Button icon={<IconCheck className="h-4 w-4" />} onClick={() => setConcluindo(true)}>Concluir conferência</Button><Button variant="ghost" className="text-rose-600" onClick={cancelar}>Cancelar</Button></>) : (
                    <><Button variant="outline" icon={<IconPrint className="h-4 w-4" />} onClick={() => { const { cab, rows } = linhasRelatorio(); printReport(`Conferência da sala ${inv.locationName}`, `${c.encontrados}/${c.esperados} encontrados · ${c.faltam} faltando · ${c.foraDoLugar} fora do lugar · ${inv.status} em ${dateBR(inv.closedAt)}`, cab, rows, { landscape: false }); }}>PDF</Button>
                        <Button variant="outline" icon={<IconDownload className="h-4 w-4" />} onClick={() => { const { cab, rows } = linhasRelatorio(); downloadCSV(`conferencia_${inv.locationName.replace(/\W+/g, '_')}`, cab, rows); }}>CSV</Button></>
                )}
            </div>

            <Modal isOpen={concluindo} onClose={() => setConcluindo(false)} size="md" title="Concluir conferência"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setConcluindo(false)} disabled={salvando}>Voltar</Button><Button onClick={concluir} loading={salvando}>Concluir e atualizar histórico</Button></div>}>
                <div className="space-y-4 text-sm text-gray-700">
                    <p><b>{c.encontrados}</b> de <b>{c.esperados}</b> encontrados. <b className="text-rose-700">{c.faltam}</b> ficarão registrados como <b>não localizados</b> no histórico de cada bem.</p>
                    {listas.fora.length > 0 && (
                        <div className="space-y-2">
                            <p className="font-bold text-gray-900">Bens achados fora do lugar</p>
                            <p className="text-xs text-gray-500">Marque os que devem passar a constar nesta sala. Os desmarcados continuam com o local do cadastro.</p>
                            {listas.fora.map((i) => (
                                <label key={i.patrimonyId} className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 p-2">
                                    <input type="checkbox" className="mt-1 accent-primary-600" checked={mover.has(i.patrimonyId)} onChange={(e) => setMover((m) => { const n = new Set(m); e.target.checked ? n.add(i.patrimonyId) : n.delete(i.patrimonyId); return n; })} />
                                    <span><b className="font-mono">#{i.tagNumber}</b> {i.name}<span className="block text-xs text-gray-500">Cadastro: {i.fromLocationName || 'sem local'} → {inv.locationName}</span></span>
                                </label>
                            ))}
                        </div>
                    )}
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Depois de concluída, a conferência não pode ser alterada.</p>
                </div>
            </Modal>
        </div>
    );
};

/** Lista de conferências + abrir nova. */
const PatrimonyInventory: React.FC = () => {
    const { patrimonyLocations } = useData();
    const [lista, setLista] = useState<InventorySummary[] | null>(null);
    const [erro, setErro] = useState('');
    const [abrir, setAbrir] = useState<string | null>(() => new URLSearchParams(window.location.search).get('id'));
    const [novo, setNovo] = useState(false);
    const [sala, setSala] = useState('');
    const [criando, setCriando] = useState(false);

    const carregar = useCallback(async () => { try { setLista(await listInventories()); setErro(''); } catch (e: any) { setErro(e.message); } }, []);
    useEffect(() => { if (!abrir) carregar(); }, [abrir, carregar]);

    const iniciar = async () => {
        if (!sala) { toast.error('Escolha a sala.'); return; }
        setCriando(true);
        try {
            const r = await createInventory(sala);
            setNovo(false); setSala(''); setAbrir(r.id);
        } catch (e: any) {
            if (e.inventoryId) { toast(e.message); setNovo(false); setAbrir(e.inventoryId); } else toast.error(e.message);
        } finally { setCriando(false); }
    };

    if (abrir) return <Conferencia id={abrir} onVoltar={() => setAbrir(null)} />;
    if (erro) return <Card><EmptyState title="Não foi possível abrir" description={erro} action={<Button onClick={carregar}>Tentar de novo</Button>} /></Card>;

    return (
        <div className="space-y-5">
            <PageHeader title="Inventário por sala" subtitle="Confira fisicamente o que está em cada sala lendo o QR das plaquetas. O sistema aponta o que falta, o que está fora do lugar e atualiza o histórico." icon={<IconCheck />}
                actions={<Button icon={<IconPlus className="h-4 w-4" />} onClick={() => setNovo(true)}>Nova conferência</Button>} />
            {lista === null ? <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" /></div>
                : lista.length === 0 ? <Card><EmptyState title="Nenhuma conferência ainda" description="Comece escolhendo uma sala. Dá para fazer tudo pelo celular." action={<Button onClick={() => setNovo(true)}>Nova conferência</Button>} /></Card>
                : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="lista-conferencias">
                        {lista.map((i) => (
                            <Card key={i.id} className="space-y-2 p-4">
                                <div className="flex items-start justify-between gap-2"><p className="font-bold text-gray-900 break-words">{i.locationName}</p><Badge variant={i.status === 'Aberta' ? 'warning' : i.status === 'Concluída' ? 'success' : 'secondary'}>{i.status}</Badge></div>
                                <p className="text-xs text-gray-500">{dateBR(i.createdAt)} · {i.startedByName || '—'}</p>
                                <p className="text-sm text-gray-700"><b>{i.counts.encontrados}/{i.counts.esperados}</b> encontrados · <span className="text-rose-700">{i.counts.faltam} faltando</span>{i.counts.foraDoLugar ? ` · ${i.counts.foraDoLugar} fora do lugar` : ''}</p>
                                <Button size="sm" variant={i.status === 'Aberta' ? 'primary' : 'outline'} onClick={() => setAbrir(i.id)}>{i.status === 'Aberta' ? 'Continuar' : 'Ver resultado'}</Button>
                            </Card>
                        ))}
                    </div>
                )}
            <Modal isOpen={novo} onClose={() => setNovo(false)} size="sm" title="Nova conferência"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNovo(false)} disabled={criando}>Cancelar</Button><Button onClick={iniciar} loading={criando}>Começar</Button></div>}>
                <div className="space-y-2"><label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Sala / local</label>
                    <SearchSelect value={sala} onChange={setSala} placeholder="Escolha a sala" searchPlaceholder="Buscar sala..." options={patrimonyLocations.map((l) => ({ value: l.id, label: l.name }))} />
                    <p className="text-xs text-gray-500">O sistema lista os bens cadastrados nessa sala. Você só precisa ler cada plaqueta.</p></div>
            </Modal>
        </div>
    );
};

export default PatrimonyInventory;
