import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { useConfirm } from './ui/ConfirmProvider';
import * as api from '../lib/api';
import { dateBR, dateTimeBR } from '../lib/format';

const UFS: Record<number, string> = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };

/** Certificado digital da escola e ligação com a Receita para trazer as notas de compra sozinho. */
export const FiscalSettingsCard: React.FC = () => {
    const [st, setSt] = useState<api.FiscalStatus | null>(null);
    const [senha, setSenha] = useState('');
    const [arquivo, setArquivo] = useState<File | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const arqRef = useRef<HTMLInputElement>(null);
    const confirmar = useConfirm();
    const carregar = useCallback(() => api.getFiscalStatus().then(setSt).catch(() => setSt(null)), []);
    useEffect(() => { carregar(); }, [carregar]);
    if (!st) return null;

    const executar = async (fn: () => Promise<any>, ok?: string) => {
        setOcupado(true);
        try { const r = await fn(); if (ok) toast.success(ok); await carregar(); return r; }
        catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
    };
    const instalar = () => executar(async () => { await api.installFiscalCertificate(arquivo!, senha); setSenha(''); setArquivo(null); if (arqRef.current) arqRef.current.value = ''; }, 'Certificado instalado.');
    const config = (c: Partial<api.FiscalStatus['config']>) => executar(() => api.saveFiscalConfig(c), 'Configuração salva.');
    const buscar = () => executar(async () => {
        const r = await api.syncFiscalNow();
        if (r.motivo === 'aguardando') toast(`A Receita pede espera. Próxima consulta possível às ${dateTimeBR(r.proximaConsultaEm)}.`, { icon: '⏳' });
        else if (r.erro) toast.error(r.erro);
        else toast.success(r.novos || r.liberadas ? `${r.novos || 0} documento(s) novo(s); ${r.liberadas || 0} XML(s) liberado(s).` : 'Consulta feita: nenhuma nota nova.');
    });
    const remover = async () => {
        if (await confirmar({ title: 'Remover o certificado?', message: 'A busca automática de notas para até um novo certificado ser instalado. As notas já baixadas continuam no sistema.', confirmLabel: 'Remover', danger: true })) executar(() => api.removeFiscalCertificate(), 'Certificado removido.');
    };
    const c = st.certificado;
    const venceEm = c.validade ? Math.ceil((new Date(c.validade).getTime() - Date.now()) / 86400000) : null;

    return (
        <Card>
            <CardHeader title="Notas fiscais da Receita (certificado digital)" subtitle="O sistema consulta sozinho as notas emitidas para o CNPJ do colégio e deixa XML e entrada de estoque a um clique." />
            <div className="space-y-5 p-5 text-sm" data-testid="fiscal-settings">
                <div className="flex flex-wrap items-center gap-2">
                    {c.instalado
                        ? <><Badge variant={venceEm !== null && venceEm < 30 ? 'warning' : 'success'}>Certificado instalado</Badge><span className="text-gray-700"><b>{c.nome}</b> · CNPJ {c.cnpj} · vale até {dateBR(c.validade)}{venceEm !== null && venceEm < 30 ? ` (vence em ${venceEm} dias — providencie a renovação)` : ''}</span></>
                        : <><Badge variant="secondary">Sem certificado</Badge><span className="text-gray-600">{c.problema || 'Instale o certificado A1 (arquivo .pfx ou .p12) do CNPJ da escola para ligar a busca automática.'}</span></>}
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
                    <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-700" htmlFor="fiscal-arquivo">{c.instalado ? 'Trocar certificado (.pfx / .p12)' : 'Arquivo do certificado (.pfx / .p12)'}</label>
                        <input id="fiscal-arquivo" ref={arqRef} type="file" accept=".pfx,.p12" onChange={(e) => setArquivo(e.target.files?.[0] || null)} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:font-semibold" />
                    </div>
                    <Input label="Senha do certificado" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
                    <Button disabled={!arquivo || !senha} loading={ocupado} onClick={instalar}>Instalar</Button>
                </div>
                <p className="-mt-2 text-xs text-gray-500">O arquivo fica só no computador do servidor, com acesso restrito, e a senha é guardada cifrada. Nada disso entra nos backups.</p>

                {c.instalado && <>
                    <div className="grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-3">
                        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={st.config.ativo} onChange={(e) => config({ ativo: e.target.checked })} data-testid="fiscal-ativo" />
                            <span><b className="text-gray-900">Buscar notas automaticamente</b><br /><span className="text-gray-600">Consulta a Receita a cada hora, no máximo.</span></span></label>
                        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={st.config.cienciaAutomatica} onChange={(e) => config({ cienciaAutomatica: e.target.checked })} data-testid="fiscal-ciencia" />
                            <span><b className="text-gray-900">Dar ciência da operação sozinho</b><br /><span className="text-gray-600">A Receita só entrega o XML completo depois que o destinatário registra a "ciência". É um registro legal em nome do CNPJ; a manifestação conclusiva (confirmar ou desconhecer a compra) tem prazo de 180 dias e deve ser feita no sistema da contabilidade ou no portal da NF-e.</span></span></label>
                        <div className="space-y-2">
                            <div><label className="mb-1 block text-xs font-semibold text-gray-700" htmlFor="fiscal-amb">Ambiente</label>
                                <select id="fiscal-amb" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" value={st.config.ambiente} onChange={(e) => config({ ambiente: e.target.value as any })}>
                                    <option value="producao">Produção (notas reais)</option><option value="homologacao">Homologação (teste da Receita)</option></select></div>
                            <div><label className="mb-1 block text-xs font-semibold text-gray-700" htmlFor="fiscal-uf">UF do colégio</label>
                                <select id="fiscal-uf" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" value={st.config.cUF} onChange={(e) => config({ cUF: Number(e.target.value) })}>
                                    {Object.entries(UFS).map(([cod, uf]) => <option key={cod} value={cod}>{uf}</option>)}</select></div>
                        </div>
                    </div>
                    <label className="flex items-start gap-3 text-xs text-gray-600"><input type="checkbox" className="mt-0.5" checked={st.config.tlsSemVerificar} onChange={(e) => config({ tlsSemVerificar: e.target.checked })} />
                        <span>Não conferir a identidade do servidor da Receita. Use só se aparecer o erro de "cadeia de certificados" ao consultar; o certificado da escola continua sendo enviado normalmente.</span></label>

                    <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
                        <Button loading={ocupado} onClick={buscar} data-testid="fiscal-buscar">Buscar notas agora</Button>
                        <Button variant="outline" onClick={remover}>Remover certificado</Button>
                        <span className="text-xs text-gray-500">{st.ultimaConsultaEm ? `Última consulta: ${dateTimeBR(st.ultimaConsultaEm)}.` : 'Ainda não consultou a Receita.'}{st.proximaConsultaEm && new Date(st.proximaConsultaEm) > new Date() ? ` Próxima: ${dateTimeBR(st.proximaConsultaEm)}.` : ''}</span>
                    </div>
                    {st.ultimoErro && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800" data-testid="fiscal-erro">Último aviso da Receita: {st.ultimoErro}</p>}
                </>}
            </div>
        </Card>
    );
};
