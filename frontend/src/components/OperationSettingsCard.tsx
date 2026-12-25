import { useData } from '../context/DataContext';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { getAppSettings, saveAppSettings, AppSettings } from '../lib/api';
import { NOMES_DIAS, retiradaTexto, atualizarRetiradaEmCache } from '../lib/pickupDays';

/** Rotina do almoxarifado: dias de retirada, nível de "pouco estoque" e quem pode movimentar bens. */
export const OperationSettingsCard: React.FC = () => {
    const [s, setS] = useState<AppSettings | null>(null);
    const [dias, setDias] = useState<number[]>([]);
    const [limite, setLimite] = useState('20');
    const [origem, setOrigem] = useState('');
    const [salvando, setSalvando] = useState(false);
    const { updateSettings } = useData();

    const aplicar = (r: AppSettings) => { setS(r); setDias(r.retiradaDias); setLimite(String(r.estoqueBaixoGeral)); setOrigem(r.origemCompras || ''); atualizarRetiradaEmCache(r.retiradaDias); };
    useEffect(() => { getAppSettings().then(aplicar).catch(() => setS(null)); }, []);
    if (!s) return null;

    const salvar = async (parcial: Partial<AppSettings>) => {
        setSalvando(true);
        try {
            const r = await saveAppSettings(parcial);
            aplicar(r);
            // o resto da tela (Início, Produtos) passa a usar o novo limite na hora
            if ('estoqueBaixoGeral' in parcial) await updateSettings({ lowStockDefault: r.estoqueBaixoGeral });
            toast.success('Configuração salva.');
        }
        catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
    };
    const alterna = (d: number) => setDias((atual) => (atual.includes(d) ? atual.filter((x) => x !== d) : [...atual, d].sort()));
    const mudou = JSON.stringify([...dias].sort()) !== JSON.stringify([...s.retiradaDias].sort());

    return (
        <Card>
            <CardHeader title="Rotina do almoxarifado" subtitle="Dias de retirada, aviso de pouco estoque e movimentação de bens pelos setores." />
            <div className="space-y-5 p-5 text-sm">
                <div>
                    <p className="mb-2 font-semibold text-gray-900">Dias de retirada dos materiais</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Dias de retirada">
                        {NOMES_DIAS.map((nome, d) => (
                            <button key={d} type="button" aria-pressed={dias.includes(d)} onClick={() => alterna(d)} data-testid={`dia-${d}`}
                                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${dias.includes(d) ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'}`}>{nome}</button>
                        ))}
                    </div>
                    <p className="mt-2 text-gray-600" data-testid="retirada-previa">O formulário, o cartaz dos setores e a consulta de estoque vão dizer: <b>"Retirada apenas {dias.length ? retiradaTexto(dias) : '—'}"</b>. Imprima de novo os cartazes depois de mudar.</p>
                    <Button className="mt-2" disabled={!dias.length || !mudou} loading={salvando} onClick={() => salvar({ retiradaDias: dias })}>Salvar dias</Button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <Input containerClassName="sm:w-64" label={'"Pouco estoque" quando restar até (unid.)'} type="number" min="1" max="9999" value={limite}
                        onChange={(e) => setLimite(e.target.value)} hint={'Vale para produtos sem ponto de reposição próprio. Aparece como "Pouco" na consulta pública.'} />
                    <Button variant="outline" loading={salvando} onClick={() => salvar({ estoqueBaixoGeral: limite.trim() === '' ? 20 : Math.max(0, Number(limite) || 0) })}>Salvar</Button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <Input containerClassName="sm:flex-1" label="Ponto de saída das compras" value={origem} onChange={(e) => setOrigem(e.target.value)} data-testid="origem-compras"
                        hint="Endereço de onde o comprador sai e para onde volta no roteiro de compras (Google Maps / Waze)." />
                    <Button variant="outline" loading={salvando} disabled={origem.trim() === (s.origemCompras || '')} onClick={() => salvar({ origemCompras: origem })}>Salvar</Button>
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-gray-200 p-3">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-primary-600" checked={s.solicitanteMovimentaDireto} data-testid="mover-direto"
                        onChange={(e) => salvar({ solicitanteMovimentaDireto: e.target.checked })} />
                    <span>
                        <span className="block font-semibold text-gray-900">Solicitantes movimentam bens do próprio setor sem aprovação</span>
                        <span className="block text-xs text-gray-500">Ligado: quem é responsável por um setor muda o bem de sala/setor na hora e o histórico registra quem fez. Desligado: o pedido vai para a gestão do patrimônio autorizar. Só vale para bens dos setores sob a responsabilidade da pessoa.</span>
                    </span>
                </label>
            </div>
        </Card>
    );
};
