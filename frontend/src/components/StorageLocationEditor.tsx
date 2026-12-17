import React, { useEffect, useMemo, useState } from 'react';
import { produtoTexto } from '../lib/search';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { useConfirm } from './ui/ConfirmProvider';
import { LOCAL_KINDS } from './StorageLocationSelect';
import { useData } from '../context/DataContext';
import { useDebounced } from './ui/Common';
import { normalize } from '../lib/format';
import type { StorageLocation } from '../types';

const LIMITE = 300;

/**
 * Criar ou editar um armário/prateleira já escolhendo os itens que ficam nele.
 * O QR Code da etiqueta aponta para o local; ao mexer na lista aqui, o QR já mostra o conteúdo novo.
 */
export const StorageLocationEditor: React.FC<{
    open: boolean; local?: StorageLocation | null; onClose: () => void; onSaved?: (id: string) => void; onDeleted?: (id: string) => void;
}> = ({ open, local, onClose, onSaved, onDeleted }) => {
    const confirmar = useConfirm();
    const { products, categories, storageLocations, addStorageLocation, updateStorageLocation, deleteStorageLocation } = useData();
    const [kind, setKind] = useState<string>('Armário');
    const [name, setName] = useState('');
    const [note, setNote] = useState('');
    const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
    const [busca, setBusca] = useState('');
    const [categoria, setCategoria] = useState('all');
    const [filtro, setFiltro] = useState<'todos' | 'semLocal' | 'marcados'>('todos');
    const [salvando, setSalvando] = useState(false);
    const q = useDebounced(normalize(busca), 150);

    // Ao abrir: preenche com o local (ou em branco) e marca os itens que já estão nele
    useEffect(() => {
        if (!open) return;
        setKind(local?.kind || 'Armário'); setName(local?.name || ''); setNote(local?.note || '');
        setEscolhidos(new Set(local ? products.filter((p) => p.storageLocation === local.id && p.isActive !== false).map((p) => p.id) : []));
        setBusca(''); setCategoria('all'); setFiltro('todos');
    }, [open, local?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const nomeLocal = useMemo(() => new Map(storageLocations.map((l) => [l.id, l.name])), [storageLocations]);
    const ativos = useMemo(() => products.filter((p) => p.isActive !== false), [products]);

    const lista = useMemo(() => ativos
        .filter((p) => categoria === 'all' || p.category?.id === categoria)
        .filter((p) => filtro === 'todos' || (filtro === 'semLocal' ? !p.storageLocation : escolhidos.has(p.id)))
        .filter((p) => !q || produtoTexto(p, p.category?.name || '').includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })), [ativos, categoria, filtro, q, escolhidos]);

    const alternar = (id: string) => setEscolhidos((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const marcarVisiveis = () => setEscolhidos((s) => { const n = new Set(s); lista.slice(0, LIMITE * 10).forEach((p) => n.add(p.id)); return n; });
    const desmarcarVisiveis = () => setEscolhidos((s) => { const n = new Set(s); lista.forEach((p) => n.delete(p.id)); return n; });

    // Quantos dos marcados hoje estão em OUTRO local (vão mudar para este)
    const vaoMudar = useMemo(() => ativos.filter((p) => escolhidos.has(p.id) && p.storageLocation && p.storageLocation !== local?.id).length, [ativos, escolhidos, local?.id]);

    const salvar = async () => {
        if (!name.trim()) { toast.error('Informe o nome (ex.: Armário 7).'); return; }
        setSalvando(true);
        try {
            const dados = { name: name.trim(), kind, note: note.trim(), productIds: [...escolhidos] };
            const r = local ? await updateStorageLocation({ id: local.id, ...dados }) : await addStorageLocation(dados);
            toast.success(`${kind} "${r.name}" salvo com ${escolhidos.size} ${escolhidos.size === 1 ? 'item' : 'itens'}.`);
            onSaved?.(r.id); onClose();
        } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };

    const excluir = async () => {
        if (!local) return;
        if (!(await confirmar({ title: `Excluir ${local.kind.toLowerCase()}`, message: `Excluir "${local.name}"? Os produtos continuam cadastrados, só ficam sem localização. Etiquetas já impressas deste local deixarão de abrir.`, confirmLabel: 'Excluir' }))) return;
        try { await deleteStorageLocation(local.id); toast.success('Local excluído.'); onDeleted?.(local.id); onClose(); } catch (e: any) { toast.error(e.message); }
    };

    return (
        <Modal isOpen={open} onClose={onClose} size="lg" title={local ? `Editar ${local.kind.toLowerCase()}` : 'Novo armário ou prateleira'}
            subtitle="Escolha onde fica e quais itens estão nele. O QR Code da etiqueta mostra esta lista sempre atualizada."
            footer={<div className="flex flex-wrap items-center justify-between gap-2">
                <div>{local && <Button variant="ghost" className="text-rose-600" onClick={excluir} disabled={salvando}>Excluir</Button>}</div>
                <div className="flex gap-2"><Button variant="secondary" onClick={onClose} disabled={salvando}>Cancelar</Button><Button onClick={salvar} loading={salvando} data-testid="salvar-local">Salvar com {escolhidos.size} {escolhidos.size === 1 ? 'item' : 'itens'}</Button></div>
            </div>}>
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <Select label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>{LOCAL_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</Select>
                    <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Armário 7  ·  Prateleira B" data-testid="nome-local" />
                </div>
                <Input label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: Corredor 2, lado esquerdo" maxLength={200} />

                <div className="rounded-xl border border-gray-200">
                    <div className="space-y-2 border-b border-gray-100 p-3">
                        <p className="text-sm font-bold text-gray-800">Itens neste local <span className="font-normal text-gray-500">({escolhidos.size} marcado{escolhidos.size === 1 ? '' : 's'})</span></p>
                        <Input placeholder="Buscar produto..." value={busca} onChange={(e) => setBusca(e.target.value)} data-testid="busca-itens-local" />
                        <div className="grid grid-cols-2 gap-2">
                            <Select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
                                <option value="all">Todas as categorias</option>
                                {[...categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </Select>
                            <Select value={filtro} onChange={(e) => setFiltro(e.target.value as any)} aria-label="Mostrar">
                                <option value="todos">Todos os produtos</option>
                                <option value="semLocal">Só os sem localização</option>
                                <option value="marcados">Só os marcados</option>
                            </Select>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                            <button type="button" className="font-bold text-primary-700 hover:underline" onClick={marcarVisiveis} disabled={!lista.length}>Marcar os {lista.length} da lista</button>
                            <span className="text-gray-300">|</span>
                            <button type="button" className="font-bold text-gray-600 hover:underline" onClick={desmarcarVisiveis} disabled={!lista.length}>Desmarcar os da lista</button>
                        </div>
                    </div>
                    <ul className="max-h-[38vh] divide-y divide-gray-100 overflow-y-auto" data-testid="itens-do-local">
                        {lista.slice(0, LIMITE).map((p) => {
                            const em = p.storageLocation && p.storageLocation !== local?.id ? nomeLocal.get(p.storageLocation) : '';
                            return (
                                <li key={p.id}><label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-gray-50">
                                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={escolhidos.has(p.id)} onChange={() => alternar(p.id)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block break-words text-sm text-gray-800">{p.name}</span>
                                        <span className="block text-xs text-gray-500">{p.category?.name || 'Sem categoria'}{em ? <b className="ml-1 text-amber-700">· hoje em {em}{escolhidos.has(p.id) ? ' (vai mudar para cá)' : ''}</b> : null}</span>
                                    </span>
                                </label></li>
                            );
                        })}
                        {lista.length > LIMITE && <li className="px-3 py-2 text-xs text-gray-500">Mostrando {LIMITE} de {lista.length}. Refine a busca ou use “Marcar os {lista.length} da lista”.</li>}
                        {!lista.length && <li className="px-3 py-8 text-center text-sm text-gray-500">Nenhum produto encontrado.</li>}
                    </ul>
                </div>
                {vaoMudar > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{vaoMudar} item(ns) marcados estão hoje em outro armário/prateleira e passarão a ficar aqui.</p>}
            </div>
        </Modal>
    );
};
