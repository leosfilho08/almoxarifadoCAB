import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { EmptyState, Spinner } from './ui/Common';
import { Pagination, usePagination } from './ui/Pagination';
import { useData } from '../context/DataContext';
import { fetchSuggestedImage, ImagemSugerida, suggestPhotosByName, uploadProductPhoto } from '../lib/api';
import { prepararFoto } from '../lib/photo';
import { textoCredito } from '../lib/creditoImagem';

type Estado = { carregando: boolean; termo: string; sugestoes: ImagemSugerida[]; aviso?: string; escolhida?: number; salvando?: boolean };

/**
 * Imagens dos produtos sem foto, a partir de fontes gratuitas (Openverse e Wikimedia Commons).
 * Nada é gravado sem a aprovação de quem está olhando: o sistema sugere, a pessoa escolhe a imagem certa.
 * O autor e a licença ficam registrados junto da foto.
 */
export const ImagensProdutosModal: React.FC<{ isOpen: boolean; onClose: () => void; onDone: () => void }> = ({ isOpen, onClose, onDone }) => {
    const { products } = useData();
    const [busca, setBusca] = useState('');
    const [salvos, setSalvos] = useState<Set<string>>(new Set());
    const [estado, setEstado] = useState<Record<string, Estado>>({});
    const fila = useRef<Promise<void>>(Promise.resolve());

    const semFoto = useMemo(() => products.filter((p) => !p.photo?.url && !salvos.has(p.id) && (p as any).isActive !== false
        && (!busca || p.name.toLowerCase().includes(busca.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [products, salvos, busca]);
    const pag = usePagination(semFoto, 5, busca);

    // uma consulta por vez e com pausa curta: o serviço gratuito limita consultas seguidas
    const buscar = useCallback((id: string, nome: string, termo = '') => {
        setEstado((e) => ({ ...e, [id]: { ...(e[id] || { sugestoes: [], termo: '' }), carregando: true, escolhida: undefined } }));
        fila.current = fila.current.then(async () => {
            try {
                const r = await suggestPhotosByName(nome, termo);
                setEstado((e) => ({ ...e, [id]: { carregando: false, termo: r.termo, sugestoes: r.sugestoes, aviso: r.aviso } }));
            } catch (err: any) { setEstado((e) => ({ ...e, [id]: { carregando: false, termo: termo, sugestoes: [], aviso: err.message } })); }
            await new Promise((ok) => setTimeout(ok, 700));
        });
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        pag.pageItems.forEach((p) => { if (!estado[p.id]) buscar(p.id, p.name); });
    }, [isOpen, pag.pageItems]);   // eslint-disable-line react-hooks/exhaustive-deps

    const usar = async (id: string, nome: string) => {
        const e = estado[id]; const s = e?.escolhida != null ? e.sugestoes[e.escolhida] : undefined;
        if (!s) return;
        setEstado((x) => ({ ...x, [id]: { ...x[id], salvando: true } }));
        try {
            const blob = await fetchSuggestedImage(s.url);
            const p = await prepararFoto(blob, 'inteiro');
            await uploadProductPhoto(id, p.foto, p.miniatura, 'internet', textoCredito(s));
            setSalvos((a) => new Set(a).add(id)); onDone();
            toast.success(`Imagem salva em "${nome}".`);
        } catch (err: any) { toast.error(err?.message || 'Não foi possível salvar a imagem.'); }
        finally { setEstado((x) => ({ ...x, [id]: { ...x[id], salvando: false } })); }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="xl" title="Imagens dos produtos"
            subtitle="Sugestões de imagens livres pelo nome do produto. Confira se é o mesmo item antes de usar: nada é salvo sem a sua escolha."
            footer={<div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Fechar</Button></div>}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <input className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm sm:w-72" placeholder="Filtrar produtos sem foto" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Filtrar produtos sem foto" />
                <span className="text-xs text-gray-500">{semFoto.length} produto(s) sem foto{salvos.size ? ` · ${salvos.size} salvo(s) agora` : ''}</span>
            </div>
            {!semFoto.length ? <EmptyState title="Nenhum produto sem foto" description="Todos os produtos ativos já têm imagem, ou nenhum combina com o filtro." /> : (
                <>
                    <ul className="space-y-3" data-testid="lista-imagens">
                        {pag.pageItems.map((p) => {
                            const e = estado[p.id];
                            return (
                                <li key={p.id} className="rounded-xl border border-gray-200 bg-white p-3" data-testid="produto-sem-foto">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-semibold text-gray-900">{p.name}</p>
                                        <form className="flex items-center gap-1.5" onSubmit={(ev) => { ev.preventDefault(); const t = (new FormData(ev.currentTarget).get('termo') as string) || ''; buscar(p.id, p.name, t); }}>
                                            <input name="termo" key={e?.termo} defaultValue={e?.termo || ''} className="w-44 rounded-lg border border-gray-300 px-2 py-1 text-xs" aria-label={`Termo de busca para ${p.name}`} placeholder="Termo de busca" />
                                            <Button type="submit" size="sm" variant="outline">Buscar</Button>
                                        </form>
                                    </div>
                                    {!e || e.carregando ? <div className="py-4"><Spinner label="Procurando imagens livres..." /></div>
                                        : !e.sugestoes.length ? <p className="mt-2 text-xs text-gray-500">{e.aviso || 'Nenhuma imagem encontrada.'}</p>
                                            : (
                                                <>
                                                    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                                                        {e.sugestoes.map((s, i) => (
                                                            <button key={s.url} type="button" onClick={() => setEstado((x) => ({ ...x, [p.id]: { ...x[p.id], escolhida: i } }))} aria-pressed={e.escolhida === i}
                                                                className={`w-28 shrink-0 rounded-lg border bg-white p-1 text-left transition ${e.escolhida === i ? 'border-primary-500 ring-2 ring-primary-300' : 'border-gray-200 hover:border-primary-300'}`}>
                                                                <img src={s.url} alt={s.nome} className="h-24 w-full rounded object-cover" loading="lazy" referrerPolicy="no-referrer" />
                                                                <span className="mt-0.5 block truncate text-[10px] text-gray-600" title={s.nome}>{s.nome}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                    {e.escolhida != null && (
                                                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-900">
                                                            <span>{textoCredito(e.sugestoes[e.escolhida])}</span>
                                                            <Button size="sm" loading={e.salvando} onClick={() => usar(p.id, p.name)} data-testid="usar-imagem">Usar esta imagem</Button>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                </li>
                            );
                        })}
                    </ul>
                    <div className="mt-3"><Pagination currentPage={pag.page} totalPages={pag.totalPages} onPageChange={pag.setPage} itemsPerPage={pag.perPage} totalItems={pag.total} /></div>
                </>
            )}
        </Modal>
    );
};
