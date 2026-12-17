import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { completeSupplierAddresses, suppliersMissingAddress, EnderecoResultado, EnderecosPendentes } from '../lib/api';
import { useData } from '../context/DataContext';

/**
 * Preenche o endereço de todos os fornecedores que ainda não têm, consultando o CNPJ de cada um
 * (base pública da Receita). Só grava onde o endereço está vazio; o que já foi digitado nunca é trocado.
 */
export const CompletarEnderecosModal: React.FC<{ aberto: boolean; aoFechar: () => void }> = ({ aberto, aoFechar }) => {
    const { refresh } = useData();
    const [info, setInfo] = useState<EnderecosPendentes | null>(null);
    const [erroInfo, setErroInfo] = useState('');
    const [rodando, setRodando] = useState(false);
    const [resultados, setResultados] = useState<EnderecoResultado[]>([]);
    const [aviso, setAviso] = useState('');
    const [terminou, setTerminou] = useState(false);
    const parar = useRef(false);

    useEffect(() => {
        if (!aberto) return;
        setInfo(null); setErroInfo(''); setResultados([]); setAviso(''); setTerminou(false); parar.current = false;
        suppliersMissingAddress().then(setInfo).catch((e) => setErroInfo(e?.message || 'Não foi possível consultar os fornecedores.'));
    }, [aberto]);

    const iniciar = async () => {
        setRodando(true); setAviso(''); setTerminou(false); parar.current = false;
        const ignorar: string[] = [];
        let acumulado: EnderecoResultado[] = [];
        try {
            for (;;) {
                const lote = await completeSupplierAddresses(8, ignorar);
                lote.resultados.forEach((r) => { if (r.situacao !== 'preenchido') ignorar.push(r.id); });
                acumulado = [...acumulado, ...lote.resultados];
                setResultados(acumulado);
                if (lote.interrompido) { setAviso(lote.interrompido + ' Tente de novo daqui a alguns minutos: o que já foi preenchido ficou salvo.'); break; }
                if (lote.restantes <= 0 || lote.resultados.length === 0) { setTerminou(true); break; }
                if (parar.current) { setAviso('Parado. O que já foi preenchido ficou salvo.'); break; }
            }
        } catch (e: any) {
            setAviso(e?.message || 'Algo deu errado no meio do caminho. O que já foi preenchido ficou salvo.');
        } finally {
            setRodando(false);
            await refresh();
            suppliersMissingAddress().then(setInfo).catch(() => {});
            const n = acumulado.filter((r) => r.situacao === 'preenchido').length;
            if (n) toast.success(`${n} endereço(s) preenchido(s).`);
        }
    };

    const preenchidos = resultados.filter((r) => r.situacao === 'preenchido').length;
    const problemas = resultados.filter((r) => r.situacao !== 'preenchido');
    const meta = info ? Math.max(info.comCnpj, 1) : 1;

    return (
        <Modal isOpen={aberto} onClose={rodando ? () => { parar.current = true; } : aoFechar} title="Completar endereços pelo CNPJ" subtitle="Usa os dados públicos da Receita para preencher o endereço de cada fornecedor." size="md"
            footer={<div className="flex flex-wrap justify-end gap-2">
                {rodando ? <Button variant="outline" onClick={() => { parar.current = true; }}>Parar</Button> : <Button variant="outline" onClick={aoFechar}>Fechar</Button>}
                {!terminou && <Button onClick={iniciar} loading={rodando} disabled={!info || info.comCnpj === 0}>{resultados.length ? 'Continuar' : 'Preencher agora'}</Button>}
            </div>}>
            {erroInfo && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{erroInfo}</p>}
            {!info && !erroInfo && <p className="text-sm text-gray-500">Conferindo os fornecedores…</p>}
            {info && (
                <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg border border-gray-200 p-3"><p className="text-xl font-semibold text-gray-900">{info.semEndereco}</p><p className="text-xs text-gray-500">sem endereço</p></div>
                        <div className="rounded-lg border border-gray-200 p-3"><p className="text-xl font-semibold text-gray-900">{info.comCnpj}</p><p className="text-xs text-gray-500">com CNPJ para consultar</p></div>
                        <div className="rounded-lg border border-gray-200 p-3"><p className="text-xl font-semibold text-gray-900">{info.semCnpj}</p><p className="text-xs text-gray-500">sem CNPJ (digitar à mão)</p></div>
                    </div>
                    {info.semEndereco === 0 && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Todos os fornecedores já têm endereço.</p>}
                    {info.comCnpj > 0 && resultados.length === 0 && !rodando && (
                        <p className="text-sm text-gray-600">Vamos consultar {info.comCnpj} fornecedor(es), uns poucos por vez. Endereços que já estão preenchidos não são alterados. O servidor precisa estar com internet.</p>
                    )}
                    {(rodando || resultados.length > 0) && (
                        <div>
                            <div className="mb-1 flex justify-between text-xs text-gray-500"><span>{resultados.length} consultado(s)</span><span>{preenchidos} preenchido(s)</span></div>
                            <div className="h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={Math.min(resultados.length, meta)}>
                                <div className="h-2 rounded-full bg-primary-600 transition-all" style={{ width: `${Math.min(100, (resultados.length / meta) * 100)}%` }} />
                            </div>
                        </div>
                    )}
                    {aviso && <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</p>}
                    {terminou && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Pronto: {preenchidos} endereço(s) preenchido(s){problemas.length ? `, ${problemas.length} para conferir à mão` : ''}.</p>}
                    {resultados.length > 0 && (
                        <ul className="max-h-64 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 text-sm">
                            {resultados.map((r) => (
                                <li key={r.id} className="flex items-start gap-2 px-3 py-2">
                                    <Badge variant={r.situacao === 'preenchido' ? 'success' : 'warning'}>{r.situacao === 'preenchido' ? 'Preenchido' : r.situacao === 'sem-endereco' ? 'Sem endereço' : 'Não achou'}</Badge>
                                    <div className="min-w-0"><p className="truncate font-medium text-gray-900">{r.nome}</p><p className="text-xs text-gray-500">{r.endereco || r.mensagem}</p></div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </Modal>
    );
};
