import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { PageHeader, EmptyState, Segmented, Spinner, useDebounced } from '../components/ui/Common';
import { AbaNotas, OrdemNotas, FiltroNotas, filtroVazio, temFiltro, filtrarNotas, ordenarNotas, resumirNotas, mesDe, rotuloMes, acharChaveNota, ehDoColegio, periodoAtalho } from '../lib/notasFiltro';
import { IconDownload, IconFile, IconPrint, IconRefresh, IconSearch } from '../components/ui/Icons';
import { Pagination, usePagination } from '../components/ui/Pagination';
import { useData } from '../context/DataContext';
import * as api from '../lib/api';
import { brl, dateBR, dateTimeBR } from '../lib/format';
import { imprimirEspelhoNfe } from '../lib/espelhoNfe';
import { InconsistencyReportModal } from './entries/XmlImportReview';

const COR: Record<string, any> = { Nova: 'info', Lançada: 'success', Ignorada: 'secondary', Cancelada: 'danger' };
const cnpjFmt = (d: string) => (d && d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d || '');

/** Central de notas fiscais de compra: chegam da Receita, o XML fica disponível e a entrada no estoque é um clique. */
export const NotasFiscais: React.FC<{ onGoToSettings?: () => void }> = ({ onGoToSettings }) => {
    const { categories, products, finalizeProductEntryImport } = useData();
    const [notas, setNotas] = useState<api.NotaFiscalRec[] | null>(null);
    const [st, setSt] = useState<api.FiscalStatus | null>(null);
    const [filtro, setFiltro] = useState<FiltroNotas>(filtroVazio('Nova'));
    const [ordem, setOrdem] = useState<OrdemNotas>('recentes');
    const [foco, setFoco] = useState('');            // chave colada: mostra só essa nota, em destaque
    const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
    const f = { ...filtro, empresa: useDebounced(filtro.empresa, 200), cnpj: useDebounced(filtro.cnpj, 200), numero: useDebounced(filtro.numero, 200) };
    const mudar = (parcial: Partial<FiltroNotas>) => { setFoco(''); setFiltro((a) => ({ ...a, ...parcial })); };
    const [chave, setChave] = useState('');
    const destaqueRef = useRef<HTMLLIElement | null>(null);
    const [ocupado, setOcupado] = useState<string>('');
    const [importData, setImportData] = useState<any>(null);
    const [notaAtual, setNotaAtual] = useState<api.NotaFiscalRec | null>(null);

    const carregar = useCallback(async () => {
        try { const [n, s] = await Promise.all([api.listNotasFiscais(), api.getFiscalStatus().catch(() => null)]); setNotas(n); setSt(s); }
        catch (e: any) { toast.error(e.message); setNotas([]); }
    }, []);
    useEffect(() => { carregar(); }, [carregar]);

    const executar = async (id: string, fn: () => Promise<any>, ok?: string) => {
        setOcupado(id);
        try { const r = await fn(); if (ok) toast.success(ok); await carregar(); return r; }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(''); }
    };

    const escolaCnpj = st?.certificado?.cnpj;
    const visiveis = useMemo(() => ordenarNotas(filtrarNotas(notas || [], { ...f, chave: foco }, escolaCnpj), ordem), [notas, f.aba, f.empresa, f.cnpj, f.numero, f.de, f.ate, f.valorMin, f.valorMax, foco, ordem, escolaCnpj]);   // eslint-disable-line react-hooks/exhaustive-deps
    const resumo = useMemo(() => resumirNotas(visiveis), [visiveis]);
    const pag = usePagination(visiveis, 20, `${f.aba}|${f.empresa}|${f.cnpj}|${f.numero}|${f.de}|${f.ate}|${foco}|${ordem}`);
    const doColegio = useMemo(() => (notas || []).filter((n) => ehDoColegio(n, escolaCnpj)), [notas, escolaCnpj]);
    const contagem = (s: string) => (notas || []).filter((n) => n.status === s && !ehDoColegio(n, escolaCnpj)).length;
    const notaFoco = foco ? (notas || []).find((n) => n.chave === foco) : undefined;
    useEffect(() => { if (notaFoco) destaqueRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); }, [notaFoco?.id, pag.page]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setSelecionadas(new Set()); }, [f.aba, f.empresa, f.cnpj, f.numero, f.de, f.ate, f.valorMin, f.valorMax]);   // eslint-disable-line react-hooks/exhaustive-deps

    const buscarAgora = () => executar('sync', async () => {
        const r = await api.syncFiscalNow();
        if (r.motivo === 'sem-certificado') toast.error('Instale o certificado digital em Backup e configurações.');
        else if (r.motivo === 'aguardando') toast(`A Receita pede espera até ${dateTimeBR(r.proximaConsultaEm)}.`, { icon: '⏳' });
        else if (r.erro) toast.error(r.erro);
        else toast.success(r.novos || r.liberadas ? `${r.novos || 0} documento(s) novo(s); ${r.liberadas || 0} XML(s) liberado(s).` : 'Consulta feita: nenhuma nota nova.');
    });
    const buscarChave = (k: string = chave) => executar('chave', async () => { const n = await api.fetchNotaPorChave(k); setChave(''); setFoco(n.chave); toast.success(`Nota ${n.numero} de ${n.emitenteNome} encontrada.`); });
    // Ao colar um DANFE/chave: se a nota já está na lista, só mostra ela em destaque; senão, busca na Receita.
    const aoColar = (texto: string) => {
        setChave(texto);
        const k = acharChaveNota(texto);
        if (!k) return;
        if ((notas || []).some((n) => n.chave === k)) { setChave(''); setFoco(k); return; }
        setFoco('');
        if (semCertificado) { toast.error('Esta nota ainda não está na lista e não há certificado instalado para buscá-la na Receita.'); return; }
        buscarChave(k);
    };
    const ignorarSelecionadas = (status: 'Ignorada' | 'Nova') => executar('lote', async () => { const r = await api.setStatusVariasNotas([...selecionadas], status); setSelecionadas(new Set()); toast.success(`${r.alteradas} nota(s) ${status === 'Ignorada' ? 'ignorada(s)' : 'devolvida(s) à fila'}.`); });

    const darEntrada = (n: api.NotaFiscalRec) => executar(n.id, async () => { const d = await api.analisarNotaFiscal(n.id); setNotaAtual(n); setImportData(d); });
    const finalizar = async (finalData: any) => {
        try { await finalizeProductEntryImport(finalData); toast.success('Entrada de produtos lançada a partir da nota fiscal.'); setImportData(null); setNotaAtual(null); await carregar(); }
        catch (e: any) { toast.error('Erro ao finalizar a entrada: ' + e.message); }
    };
    const espelho = (n: api.NotaFiscalRec) => executar(n.id, async () => { const r = await api.getEspelhoNota(n.id); imprimirEspelhoNfe(r.xml); });
    const baixar = (n: api.NotaFiscalRec) => executar(n.id, () => api.downloadNotaXml(n.id, n.chave));

    const semCertificado = !!st && !st.certificado?.instalado;
    const abaAtual: AbaNotas = filtro.aba;

    return (
        <div className="space-y-5" data-testid="notas-fiscais">
            <PageHeader title="Notas fiscais de compra" icon={<IconFile className="h-6 w-6" />}
                subtitle="As notas emitidas para o CNPJ do colégio chegam da Receita; baixe o XML, imprima o espelho ou dê entrada no estoque."
                actions={<Button variant="outline" icon={<IconRefresh className="h-4 w-4" />} loading={ocupado === 'sync'} onClick={buscarAgora} disabled={!!semCertificado}>Buscar na Receita</Button>} />

            {semCertificado && (
                <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="sem-certificado">
                    Para trazer as notas sozinho, instale o certificado digital (A1) da escola em <b>Backup e configurações</b>.
                    {onGoToSettings && <> <button className="font-bold underline" onClick={onGoToSettings}>Abrir configurações</button></>}
                </Card>
            )}
            {st?.ultimoErro && !semCertificado && <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Último aviso da Receita: {st.ultimoErro}</Card>}

            <Card className="p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <Input containerClassName="flex-1" label="Colar o DANFE ou a chave de acesso (44 números)" value={chave} onChange={(e) => aoColar(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (acharChaveNota(t)) { e.preventDefault(); aoColar(t); } }} placeholder="Cole a chave impressa na nota ou no DANFE: a nota aparece sozinha, em destaque" data-testid="nf-chave" />
                    <Button loading={ocupado === 'chave'} disabled={!acharChaveNota(chave) || semCertificado} onClick={() => buscarChave(acharChaveNota(chave) || chave)}>Buscar na Receita</Button>
                </div>
                <p className="mt-2 text-xs text-gray-500">Se a nota já estiver na lista, ela aparece sozinha e selecionada; se não, é buscada na Receita. Só aparecem notas emitidas contra o CNPJ do colégio. Cupom fiscal (NFC-e) não passa por aqui: continua pelo botão de cupom na tela de entradas.</p>
            </Card>

            {notaFoco && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-300 bg-primary-50 px-4 py-3 text-sm text-primary-900" data-testid="faixa-foco">
                    <span>Mostrando só a nota colada: <b>NF {notaFoco.numero || '—'}</b> · {notaFoco.emitenteNome}</span>
                    <Button size="sm" variant="outline" onClick={() => setFoco('')}>Mostrar todas as notas</Button>
                </div>
            )}

            <div className={foco ? 'hidden' : 'space-y-3'}>
                <Segmented value={abaAtual} onChange={(v) => mudar({ aba: v })} options={[
                    { value: 'Nova', label: `Para dar entrada (${contagem('Nova')})` }, { value: 'Lançada', label: `Lançadas (${contagem('Lançada')})` },
                    { value: 'Ignorada', label: `Ignoradas (${contagem('Ignorada')})` },
                    ...(doColegio.length ? [{ value: 'Colegio' as AbaNotas, label: `Emitidas pelo colégio (${doColegio.length})` }] : []),
                    { value: 'todas', label: 'Todas' }]} />
                <Card className="p-4" data-testid="filtros-notas">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Input label="Empresa" value={filtro.empresa} onChange={(e) => mudar({ empresa: e.target.value })} placeholder="Nome do fornecedor" data-testid="f-empresa" />
                        <Input label="CNPJ" value={filtro.cnpj} onChange={(e) => mudar({ cnpj: e.target.value })} placeholder="Com ou sem pontuação" inputMode="numeric" data-testid="f-cnpj" />
                        <Input label="Nº da nota" value={filtro.numero} onChange={(e) => mudar({ numero: e.target.value })} placeholder="Ex.: 299642" inputMode="numeric" data-testid="f-numero" />
                        <label className="block text-sm font-medium text-gray-700">Ordenar por
                            <select className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemNotas)} data-testid="f-ordem">
                                <option value="recentes">Mais recentes</option><option value="antigas">Mais antigas</option>
                                <option value="maior">Maior valor</option><option value="menor">Menor valor</option><option value="empresa">Empresa (A–Z)</option>
                            </select>
                        </label>
                        <Input label="Valor a partir de (R$)" value={filtro.valorMin || ''} onChange={(e) => mudar({ valorMin: e.target.value })} placeholder="Ex.: 500" inputMode="decimal" data-testid="f-vmin" />
                        <Input label="Valor até (R$)" value={filtro.valorMax || ''} onChange={(e) => mudar({ valorMax: e.target.value })} placeholder="Ex.: 800,00" inputMode="decimal" data-testid="f-vmax" />
                        <Input label="Emitida a partir de" type="date" value={filtro.de} onChange={(e) => mudar({ de: e.target.value })} data-testid="f-de" />
                        <Input label="Emitida até" type="date" value={filtro.ate} onChange={(e) => mudar({ ate: e.target.value })} data-testid="f-ate" />
                        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
                            {([['7d', '7 dias'], ['30d', '30 dias'], ['mes', 'Este mês'], ['ano', 'Este ano']] as const).map(([k, rot]) => (
                                <button key={k} type="button" className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50"
                                    onClick={() => { const [de, ate] = periodoAtalho(k); mudar({ de, ate }); }}>{rot}</button>
                            ))}
                            {temFiltro(filtro) && <button type="button" className="px-2 py-1.5 text-xs font-bold text-primary-700 underline" onClick={() => mudar({ empresa: '', cnpj: '', numero: '', de: '', ate: '', valorMin: '', valorMax: '' })} data-testid="limpar-filtros">Limpar filtros</button>}
                        </div>
                    </div>
                </Card>
            </div>

            {notas !== null && visiveis.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600" data-testid="resumo-notas">
                    <span><b className="text-gray-900">{resumo.qtd}</b> {resumo.qtd === 1 ? 'nota' : 'notas'} · <b className="text-gray-900">{brl(resumo.valor)}</b>{temFiltro(filtro) && !foco ? ' com os filtros aplicados' : ''}</span>
                    {!foco && (abaAtual === 'Nova' || abaAtual === 'Ignorada') && (
                        <span className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 text-xs font-bold"><input type="checkbox" className="h-4 w-4"
                                checked={pag.pageItems.length > 0 && pag.pageItems.every((n) => selecionadas.has(n.id))}
                                onChange={(e) => setSelecionadas((a) => { const c = new Set(a); pag.pageItems.forEach((n) => (e.target.checked ? c.add(n.id) : c.delete(n.id))); return c; })} aria-label="Selecionar as notas desta página" />Selecionar esta página</label>
                            {selecionadas.size > 0 && <Button size="sm" variant="outline" loading={ocupado === 'lote'} onClick={() => ignorarSelecionadas(abaAtual === 'Nova' ? 'Ignorada' : 'Nova')} data-testid="lote">
                                {abaAtual === 'Nova' ? `Ignorar ${selecionadas.size} selecionada(s)` : `Devolver ${selecionadas.size} à fila`}</Button>}
                        </span>
                    )}
                </div>
            )}

            {notas === null ? <div className="py-10 text-center"><Spinner label="Carregando notas" /></div>
                : !visiveis.length ? <EmptyState title="Nenhuma nota aqui" description={temFiltro(filtro) ? 'Nenhuma nota combina com os filtros. Tente limpar alguns deles.' : semCertificado ? 'Instale o certificado para a Receita começar a entregar as notas.' : 'Quando o fornecedor emitir uma nota para o colégio, ela aparece nesta lista.'} />
                    : <Card className="overflow-hidden">
                        <ul className="divide-y divide-gray-100" data-testid="lista-notas">
                            {pag.pageItems.map((n, i) => (
                                <React.Fragment key={n.id}>
                                {ordem !== 'maior' && ordem !== 'menor' && ordem !== 'empresa' && !foco && (i === 0 || mesDe(pag.pageItems[i - 1]) !== mesDe(n)) && (() => { const r = resumo.porMes.get(mesDe(n)); return (
                                    <li className="flex items-center justify-between bg-gray-50 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-gray-500" data-testid="cabecalho-mes">
                                        <span>{rotuloMes(mesDe(n))}</span><span className="font-semibold normal-case">{r?.qtd} {r?.qtd === 1 ? 'nota' : 'notas'} · {brl(r?.valor)}</span></li>); })()}
                                <li ref={foco === n.chave ? destaqueRef : undefined} aria-current={foco === n.chave ? 'true' : undefined}
                                    className={`flex flex-col gap-3 p-4 lg:flex-row lg:items-center ${foco === n.chave ? 'bg-primary-50 ring-2 ring-inset ring-primary-400' : ''}`} data-testid="nota-item">
                                    {!foco && (abaAtual === 'Nova' || abaAtual === 'Ignorada') && (
                                        <input type="checkbox" className="h-4 w-4 shrink-0" checked={selecionadas.has(n.id)} aria-label={`Selecionar a nota ${n.numero}`}
                                            onChange={(e) => setSelecionadas((a) => { const c = new Set(a); e.target.checked ? c.add(n.id) : c.delete(n.id); return c; })} />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2"><b className="text-gray-900">{n.emitenteNome || 'Emitente não informado'}</b><Badge variant={COR[n.status]}>{n.status}</Badge>{ehDoColegio(n, escolaCnpj) && <Badge variant="secondary">Emitida pelo colégio</Badge>}
                                            {!n.temXml && n.status !== 'Cancelada' && <Badge variant="warning">XML a liberar</Badge>}</div>
                                        <p className="mt-0.5 text-xs text-gray-600">NF {n.numero || '—'} · {n.emitidaEm ? dateBR(n.emitidaEm) : 'sem data'} · {brl(n.valor)} · CNPJ {cnpjFmt(n.emitenteCnpj)}</p>
                                        <p className="mt-0.5 truncate font-mono text-[11px] text-gray-400" title={n.chave}>{n.chave}</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {n.temXml ? <>
                                            {n.status === 'Nova' && <Button size="sm" loading={ocupado === n.id} onClick={() => darEntrada(n)} data-testid="dar-entrada">Dar entrada</Button>}
                                            <Button size="sm" variant="outline" icon={<IconDownload className="h-4 w-4" />} disabled={ocupado === n.id} onClick={() => baixar(n)}>XML</Button>
                                            <Button size="sm" variant="outline" icon={<IconPrint className="h-4 w-4" />} disabled={ocupado === n.id} onClick={() => espelho(n)}>Espelho</Button>
                                        </> : n.status !== 'Cancelada' && <Button size="sm" variant="secondary" loading={ocupado === n.id} onClick={() => executar(n.id, () => api.liberarNotaFiscal(n.id), 'XML liberado pela Receita.')}>Liberar XML</Button>}
                                        {n.status === 'Nova' && <Button size="sm" variant="ghost" onClick={() => executar(n.id, () => api.setStatusNotaFiscal(n.id, 'Ignorada'))}>Ignorar</Button>}
                                        {n.status === 'Ignorada' && <Button size="sm" variant="ghost" onClick={() => executar(n.id, () => api.setStatusNotaFiscal(n.id, 'Nova'))}>Voltar para a fila</Button>}
                                    </div>
                                </li>
                                </React.Fragment>
                            ))}
                        </ul>
                        <div className="border-t border-gray-100 p-3"><Pagination currentPage={pag.page} totalPages={pag.totalPages} onPageChange={pag.setPage} itemsPerPage={pag.perPage} totalItems={pag.total} /></div>
                    </Card>}

            <InconsistencyReportModal isOpen={!!importData} onClose={() => { setImportData(null); setNotaAtual(null); }} importData={importData} categories={categories} allProducts={products} onFinalize={finalizar} />
        </div>
    );
};

export default NotasFiscais;
