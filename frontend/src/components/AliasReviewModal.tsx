import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Spinner, EmptyState } from './ui/Common';
import { getAliasReview, applyAliases, AliasReviewItem } from '../lib/api';

/**
 * Revisão do catálogo: lista os produtos que ainda não têm apelido mas para os quais o sistema
 * já sabe sugerir (dicionário, apelidos aprendidos ou produto parecido). O administrador marca o que serve e aplica.
 */
export const AliasReviewModal: React.FC<{ isOpen: boolean; onClose: () => void; onDone: () => void }> = ({ isOpen, onClose, onDone }) => {
    const [dados, setDados] = useState<{ totalSemApelido: number; items: AliasReviewItem[] } | null>(null);
    const [marcados, setMarcados] = useState<Record<string, Set<string>>>({});
    const [aplicando, setAplicando] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setDados(null);
        getAliasReview().then((d) => {
            setDados(d);
            // começa com tudo marcado: o administrador só desmarca o que não serve
            setMarcados(Object.fromEntries(d.items.map((i) => [i.id, new Set(i.suggestions.map((s) => s.alias))])));
        }).catch((e) => toast.error(e.message));
    }, [isOpen]);

    const alternar = (id: string, alias: string) => setMarcados((m) => {
        const set = new Set(m[id] || []); set.has(alias) ? set.delete(alias) : set.add(alias);
        return { ...m, [id]: set };
    });
    const total = Object.values(marcados).reduce((s, set) => s + set.size, 0);

    const aplicar = async () => {
        const items = Object.entries(marcados).filter(([, set]) => set.size).map(([id, set]) => ({ id, aliases: [...set] }));
        if (!items.length) return;
        setAplicando(true);
        try {
            const r = await applyAliases(items);
            toast.success(`Apelidos aplicados em ${r.atualizados} produto(s).`);
            onDone(); onClose();
        } catch (e: any) { toast.error(e.message); } finally { setAplicando(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" title="Sugerir apelidos"
            subtitle="Produtos sem apelido para os quais o sistema já tem sugestão. Desmarque o que não serve."
            footer={<div className="flex justify-between gap-2"><Button variant="secondary" onClick={onClose}>Fechar</Button><Button onClick={aplicar} loading={aplicando} disabled={!total}>Aplicar {total} apelido(s)</Button></div>}>
            {!dados ? <Spinner label="Analisando o catálogo..." /> : dados.items.length === 0 ? (
                <EmptyState title="Nada a sugerir" description={`${dados.totalSemApelido} produto(s) ainda sem apelido, mas nenhum tem sugestão no momento. Digite apelidos no cadastro do produto: o sistema aprende e passa a sugerir para itens parecidos.`} />
            ) : (
                <ul className="space-y-2" data-testid="revisao-apelidos">
                    {dados.items.map((i) => (
                        <li key={i.id} className="rounded-xl border border-gray-200 bg-white p-3">
                            <p className="font-semibold text-gray-900">{i.name} <span className="text-xs font-normal text-gray-500">· {i.category}</span></p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {i.suggestions.map((s) => {
                                    const on = marcados[i.id]?.has(s.alias);
                                    return (
                                        <button key={s.alias} type="button" onClick={() => alternar(i.id, s.alias)} title={s.origem} aria-pressed={on}
                                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 text-gray-600'}`}>{on ? '✓ ' : ''}{s.alias}</button>
                                    );
                                })}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Modal>
    );
};
