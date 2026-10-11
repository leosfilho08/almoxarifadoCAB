import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { getEmailStatus, sendTestEmail } from '../lib/api';

/** Relatório mensal por e-mail: situação, destinatários e envio de teste. */
export const EmailReportCard: React.FC = () => {
    const [s, setS] = useState<any>(null);
    const [para, setPara] = useState('');
    const [enviando, setEnviando] = useState(false);
    useEffect(() => { getEmailStatus().then(setS).catch(() => setS(null)); }, []);
    if (!s) return null;

    const testar = async () => {
        setEnviando(true);
        try { const r = await sendTestEmail(para || undefined); toast.success(`Resumo de ${r.referencia} enviado para ${r.destinatarios.join(', ')}.`); }
        catch (e: any) { toast.error(e.message); } finally { setEnviando(false); }
    };

    return (
        <Card>
            <CardHeader title="Relatório mensal por e-mail"
                subtitle={s.ativo ? `Todo dia ${s.dia}, a partir das ${s.hora}h` : 'Desligado — configure o e-mail de envio no servidor'}
                actions={<Badge variant={s.ativo ? 'success' : 'secondary'}>{s.ativo ? 'Ativo' : 'Desligado'}</Badge>} />
            <div className="space-y-3 p-5 text-sm">
                {s.ativo ? (
                    <>
                        <p>Destinatários: <b>{s.destinatarios.join(', ')}</b> · Servidor de envio: {s.host}:{s.porta}</p>
                        {s.ultimoResultado && <p className="text-emerald-700">Último envio: {s.ultimoResultado}</p>}
                        {s.ultimoErro && <p className="text-rose-700">Último erro: {s.ultimoErro}</p>}
                    </>
                ) : (
                    <p className="text-gray-600">
                        Para ligar, preencha no arquivo <code>backend/.env</code>: <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code> e <code>REPORT_EMAIL_TO</code>
                        (destinatários separados por vírgula) e reinicie o sistema. No Google Workspace, use <code>smtp.gmail.com</code>, porta 587, e uma <b>senha de app</b>.
                    </p>
                )}
                <p className="text-gray-600">O e-mail traz o gasto do mês anterior com as comparações, o gasto por setor com o orçamento, os indicadores do processo e a planilha em anexo.</p>
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <Input containerClassName="flex-1" label="Enviar um teste agora para (vazio = destinatários configurados)" type="email" value={para} onChange={(e) => setPara(e.target.value)} placeholder="seu@email" disabled={!s.ativo} />
                    <Button onClick={testar} loading={enviando} disabled={!s.ativo}>Enviar teste</Button>
                </div>
            </div>
        </Card>
    );
};
