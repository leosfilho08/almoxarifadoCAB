import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Spinner } from './ui/Common';
import { getUnitsSummary, mergeUnits } from '../lib/api';
import { UNITS_OF_MEASURE } from '../constants';
import { cn } from './ui/cn';
import { useConfirm } from './ui/ConfirmProvider';

/**
 * Padronizar unidades: mostra todas as unidades em uso (com quantos produtos usam cada uma)
 * e unifica sinônimos — "UN", "UND" e "Unidade" viram "Unidade" — para relatórios e etiquetas
 * ficarem consistentes. Só muda o NOME da unidade; quantidades e estoque não são alterados.
 */
export const UnitsCleanupModal: React.FC<{ isOpen: boolean; onClose: () => void; onDone: () => void }> = ({ isOpen, onClose, onDone }) => {
    const confirm = useConfirm();
    const [lista, setLista] = useState<{ unit: string; count: number; exemplos: string[]; sugestao: string | null }[] | null>(null);
    const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
    const [destino, setDestino] = useState('');
    const [aplicando, setAplicando] = useState(false);

    const carregar = () => getUnitsSummary().then(setLista).catch((e) => toast.error(e.message));
    useEffect(() => { if (isOpen) { setLista(null); setMarcadas(new Set()); setDestino(''); carregar(); } }, [isOpen]);

    const unificar = async (de: string[], para: string) => {
        if (!de.length || !para.trim()) return;
        const total = (lista || []).filter((l) => de.includes(l.unit)).reduce((s, l) => s + l.count, 0);
        if (!(await confirm({ title: 'Trocar unidade', message: `Trocar a unidade de ${total} produto(s) de ${de.map((d) => `"${d}"`).join(', ')} para "${para}"?\nSó o nome da unidade muda — quantidades e estoque continuam iguais.`, confirmLabel: 'Trocar unidade', danger: false }))) return;
        setAplicando(true);
        try {
            const r = await mergeUnits(de, para.trim());
            toast.success(r.message);
            setMarcadas(new Set()); setDestino('');
            await carregar(); onDone();
        } catch (e: any) { toast.error(e.message); } finally { setAplicando(false); }
    };

    const comSugestao = (lista || []).filter((l) => l.sugestao);

    const aplicarTodasSugestoes = async () => {
        if (!comSugestao.length) return;
        if (!(await confirm({ title: 'Aplicar sugestões', message: `${comSugestao.map((l) => `"${l.unit}" → "${l.sugestao}" (${l.count})`).join('\n')}`, confirmLabel: `Aplicar ${comSugestao.length} sugestão(ões)`, danger: false }))) return;
        setAplicando(true);
        try {
            for (const l of comSugestao) await mergeUnits([l.unit], l.sugestao!);
            toast.success('Sugestões aplicadas.');
            await carregar(); onDone();
        } catch (e: any) { toast.error(e.message); } finally { setAplicando(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" title="Padronizar unidades"
            subtitle="Unifique nomes diferentes para a mesma unidade (ex.: UN, UND e Unidade). Quantidades e estoque não mudam."
            footer={<div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Fechar</Button></div>}>
            {!lista ? <Spinner label="Carregando unidades..." /> : (
                <div className="space-y-4">
                    {comSugestao.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                            <span><b>{comSugestao.length}</b> unidade(s) parecem siglas de nota fiscal com nome padrão conhecido.</span>
                            <Button size="sm" onClick={aplicarTodasSugestoes} loading={aplicando}>Aplicar todas as sugestões</Button>
                        </div>
                    )}
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="table-base">
                            <thead><tr><th className="w-8"></th><th>Unidade em uso</th><th className="!text-right">Produtos</th><th>Exemplos</th><th>Sugestão</th></tr></thead>
                            <tbody>
                                {lista.map((l) => (
                                    <tr key={l.unit} className={cn(marcadas.has(l.unit) && 'bg-primary-50')}>
                                        <td><input type="checkbox" className="h-4 w-4 accent-primary-600" aria-label={`Selecionar ${l.unit}`} checked={marcadas.has(l.unit)}
                                            onChange={() => setMarcadas((prev) => { const n = new Set(prev); n.has(l.unit) ? n.delete(l.unit) : n.add(l.unit); return n; })} /></td>
                                        <td className="font-semibold">{l.unit}{!UNITS_OF_MEASURE.includes(l.unit) && <Badge variant="warning">fora da lista</Badge>}</td>
                                        <td className="text-right">{l.count}</td>
                                        <td className="text-xs text-gray-500">{l.exemplos.join(' · ')}</td>
                                        <td>{l.sugestao ? (
                                            <button type="button" disabled={aplicando} onClick={() => unificar([l.unit], l.sugestao!)}
                                                className="rounded-lg border border-sky-300 px-2 py-1 text-xs font-bold text-sky-800 hover:bg-sky-50">→ {l.sugestao}</button>
                                        ) : <span className="text-xs text-gray-600">—</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                        <div className="flex-1">
                            <label htmlFor="unidade-destino" className="field-label">Unificar as {marcadas.size} unidade(s) marcada(s) em:</label>
                            <input id="unidade-destino" list="unidades-padrao" className="field" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Ex.: Unidade" />
                            <datalist id="unidades-padrao">{UNITS_OF_MEASURE.map((u) => <option key={u} value={u} />)}</datalist>
                        </div>
                        <Button onClick={() => unificar([...marcadas], destino)} disabled={!marcadas.size || !destino.trim()} loading={aplicando}>Unificar</Button>
                    </div>
                    <p className="text-xs text-gray-500">Atenção: unifique apenas nomes da <b>mesma</b> unidade. "CX" (caixa) e "UN" (unidade) são coisas diferentes — trocar uma pela outra deixa o estoque errado.</p>
                </div>
            )}
        </Modal>
    );
};
