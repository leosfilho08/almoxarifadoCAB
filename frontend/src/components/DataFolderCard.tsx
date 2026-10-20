import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { getDataStatus, recoverPhotos } from '../lib/api';

/** Onde ficam os dados (fora do programa) e recuperação de fotos perdidas em atualizações antigas. */
export const DataFolderCard: React.FC = () => {
    const [s, setS] = useState<any>(null);
    const [pasta, setPasta] = useState('');
    const [buscando, setBuscando] = useState(false);
    const carregar = () => getDataStatus().then(setS).catch(() => setS(null));
    useEffect(() => { carregar(); }, []);
    if (!s) return null;

    const procurar = async () => {
        setBuscando(true);
        try {
            const r = await recoverPhotos(pasta.trim() || undefined);
            if (!r.faltavam) toast.success('Nenhuma foto faltando.');
            else toast[r.recuperadas ? 'success' : 'error'](`${r.recuperadas} de ${r.faltavam} arquivo(s) recuperados${r.aindaFaltando ? ` · ainda faltam ${r.aindaFaltando}` : ''}.`, { duration: 7000 });
            carregar();
        } catch (e: any) { toast.error(e.message); } finally { setBuscando(false); }
    };

    return (
        <Card>
            <CardHeader title="Pasta de dados" subtitle="Fotos, backups, registros e configuração ficam fora da pasta do programa — atualizar o sistema não apaga nada." />
            <div className="space-y-3 p-5 text-sm">
                <dl className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-x-3 gap-y-1">
                    <dt className="text-gray-500">Pasta de dados</dt><dd className="font-mono break-all">{s.pastaDeDados}</dd>
                    <dt className="text-gray-500">Fotos</dt><dd className="font-mono break-all">{s.fotos}</dd>
                    <dt className="text-gray-500">Backups</dt><dd className="font-mono break-all">{s.backups}</dd>
                    <dt className="text-gray-500">Configuração</dt><dd className="font-mono break-all">{s.config}</dd>
                </dl>
                {s.arquivosFaltando > 0 ? (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                        <b>{s.arquivosFaltando} arquivo(s) de foto</b> citados no cadastro não estão na pasta de fotos — provavelmente ficaram na pasta de uma versão anterior do programa.
                    </p>
                ) : <p className="text-emerald-700">Todas as {s.totalComFoto} foto(s) do cadastro estão no lugar.</p>}
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <Input containerClassName="flex-1" label="Procurar também nesta pasta (opcional)" value={pasta} onChange={(e) => setPasta(e.target.value)} placeholder="Ex.: /home/almox/Área de Trabalho" />
                    <Button onClick={procurar} loading={buscando}>Procurar fotos perdidas</Button>
                </div>
                <p className="text-xs text-gray-500">A busca percorre a pasta do usuário procurando instalações antigas do GAP e traz de volta só as fotos que o cadastro ainda usa. Nada é apagado das pastas antigas.</p>
            </div>
        </Card>
    );
};
