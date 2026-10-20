import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { getBackupStatus, runBackupNow } from '../lib/api';
import { dateTimeBR } from '../lib/format';
import { IconCheck, IconAlert } from './ui/Icons';

/** Situação do backup automático: último backup, se foi verificado e se está atrasado. */
export const BackupStatusCard: React.FC = () => {
    const [s, setS] = useState<any>(null);
    const [rodando, setRodando] = useState(false);
    const carregar = () => getBackupStatus().then(setS).catch(() => setS(null));
    useEffect(() => { carregar(); }, []);

    const agora = async () => {
        setRodando(true);
        try {
            const r = await runBackupNow();
            if (r.ok) toast.success(`Backup feito e verificado: ${r.registros} registros.`);
            else toast.error(r.erro || 'O backup foi gravado, mas a verificação encontrou divergências.');
            carregar();
        } catch (e: any) { toast.error(e.message); } finally { setRodando(false); }
    };

    if (!s) return null;
    const ok = s.ultimoOk;
    return (
        <Card>
            <CardHeader title="Backup automático"
                subtitle={s.ativo ? `Todos os dias a partir das ${s.hora}h · guarda ${s.manterDias} dias` : 'Desligado (BACKUP_AUTO=false)'}
                actions={<Button size="sm" onClick={agora} loading={rodando}>Fazer backup agora</Button>} />
            <div className="space-y-3 p-5">
                {s.atrasado ? (
                    <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                        <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span><b>Atenção:</b> não há backup verificado nas últimas 30 horas. {s.ultimo?.erro ? `Último erro: ${s.ultimo.erro}` : 'Clique em "Fazer backup agora".'}</span>
                    </p>
                ) : ok ? (
                    <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                        <IconCheck className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>Último backup em <b>{dateTimeBR(ok.quando)}</b> · {ok.registros} registros · {ok.tamanhoKB} KB · <b>conferido com o banco</b>.</span>
                    </p>
                ) : null}
                <p className="text-xs text-gray-500">Pasta no servidor: <span className="font-mono">{s.pasta}</span> · {s.totalArquivos} arquivo(s). Copie periodicamente para outro local (pen drive, nuvem ou outro computador).</p>
                {s.historico?.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="table-base">
                            <thead><tr><th>Quando</th><th>Origem</th><th className="!text-right">Registros</th><th>Verificação</th></tr></thead>
                            <tbody>
                                {s.historico.slice(0, 7).map((h: any, i: number) => (
                                    <tr key={i}>
                                        <td className="whitespace-nowrap">{dateTimeBR(h.quando)}</td>
                                        <td className="text-xs">{h.motivo}</td>
                                        <td className="text-right">{h.registros ?? '—'}</td>
                                        <td>{h.erro ? <Badge variant="danger">Falhou</Badge> : h.verificado ? <Badge variant="success">Conferido</Badge> : <Badge variant="warning">Divergência</Badge>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </Card>
    );
};
