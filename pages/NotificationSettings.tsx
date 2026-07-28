import React, { useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { getNotificationSettings, updateNotificationSettings, sendTestEmail } from '../lib/api';
import toast from 'react-hot-toast';

const PLACEHOLDERS = [
    { key: '{{sectorName}}', description: 'Nome do setor que fez o pedido' },
    { key: '{{createdByName}}', description: 'Nome de quem registrou o pedido' },
    { key: '{{itemsList}}', description: 'Lista dos itens do pedido, um por linha' },
    { key: '{{orderId}}', description: 'Identificador do pedido' },
];

const NotificationSettings: React.FC = () => {
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [testEmailTo, setTestEmailTo] = useState('');
    const [isSendingTest, setIsSendingTest] = useState(false);

    useEffect(() => {
        getNotificationSettings()
            .then(data => {
                setSubject(data.orderCreatedSubject);
                setBody(data.orderCreatedBody);
                setEmailConfigured(data.emailConfigured);
            })
            .catch(() => toast.error('Não foi possível carregar as configurações de notificação.'))
            .finally(() => setIsLoading(false));
    }, []);

    const handleSendTestEmail = async () => {
        setIsSendingTest(true);
        try {
            const result = await sendTestEmail(testEmailTo || undefined);
            toast.success(result.message);
        } catch (error: any) {
            toast.error(error.message || 'Erro ao enviar e-mail de teste.');
        } finally {
            setIsSendingTest(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await updateNotificationSettings({ orderCreatedSubject: subject, orderCreatedBody: body });
            toast.success('Modelo de notificação atualizado com sucesso.');
        } catch (error: any) {
            toast.error(error.message || 'Erro ao salvar as configurações.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return <div className="p-8 text-center text-gray-500 text-[14px]">Carregando...</div>;
    }

    return (
        <div className="space-y-8 animate-fade-in">
            <div>
                <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Notificações</h1>
                <p className="text-[15px] text-gray-600 mt-1">Defina a mensagem de e-mail enviada aos administradores sempre que um novo pedido for registrado.</p>
            </div>

            <div className={`p-4 rounded-xl border text-[13px] flex items-start gap-3 ${
                emailConfigured ? 'bg-apple-green/10 border-green-100 text-green-900' : 'bg-apple-red/5 border-apple-red/20 text-apple-red'
            }`}>
                <div className={`w-2 h-2 rounded-full mt-1.5 ${emailConfigured ? 'bg-apple-green/100' : 'bg-apple-red/100'}`} />
                <div>
                    <p className="font-semibold">{emailConfigured ? 'E-mail configurado' : 'E-mail NÃO configurado'}</p>
                    <p className="mt-0.5">
                        {emailConfigured
                            ? 'O servidor SMTP está configurado. Use o teste abaixo para confirmar que o envio está chegando de fato.'
                            : 'Faltam as variáveis SMTP_HOST / SMTP_USER / SMTP_PASS em backend/.env — sem elas, nenhum e-mail é enviado (os pedidos continuam funcionando normalmente). Configure-as e reinicie o backend.'}
                    </p>
                </div>
            </div>

            <Card className="p-6">
                <h2 className="text-[15px] font-semibold text-gray-900 mb-1">Enviar E-mail de Teste</h2>
                <p className="text-[13px] text-gray-600 mb-4">Confirma se o envio está funcionando de ponta a ponta, sem precisar criar um pedido de verdade.</p>
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1">
                        <Input
                            placeholder="Deixe em branco para usar o seu próprio e-mail cadastrado"
                            type="email"
                            value={testEmailTo}
                            onChange={e => setTestEmailTo(e.target.value)}
                            disabled={isSendingTest}
                        />
                    </div>
                    <Button onClick={handleSendTestEmail} disabled={isSendingTest} variant="secondary">
                        {isSendingTest ? 'Enviando...' : 'Enviar Teste'}
                    </Button>
                </div>
            </Card>

            <Card className="p-6">
                <div className="mb-5 p-4 bg-apple-blue/5 border border-blue-100 rounded-xl text-[12px] text-blue-900">
                    <p className="font-semibold mb-1.5">Como funciona</p>
                    <ul className="list-disc ml-4 space-y-1">
                        <li>O e-mail é enviado apenas para usuários <strong>Admin</strong> com e-mail cadastrado (tela de Usuários).</li>
                        <li>Se o servidor de e-mail (SMTP) não estiver configurado, os pedidos continuam funcionando normalmente — só o envio é ignorado.</li>
                        <li>Use os placeholders abaixo dentro do assunto/mensagem; eles são substituídos automaticamente pelos dados do pedido.</li>
                    </ul>
                </div>

                <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {PLACEHOLDERS.map(p => (
                        <div key={p.key} className="flex items-center gap-2 text-[12px] p-2.5 bg-gray-50 rounded-lg">
                            <code className="font-mono font-semibold text-apple-blue">{p.key}</code>
                            <span className="text-gray-600">{p.description}</span>
                        </div>
                    ))}
                </div>

                <form onSubmit={handleSave} className="space-y-4">
                    <Input label="Assunto do E-mail" value={subject} onChange={e => setSubject(e.target.value)} required disabled={isSaving} />
                    <div>
                        <label className="block text-[13px] font-medium text-gray-700 mb-1.5">Corpo da Mensagem</label>
                        <textarea
                            value={body}
                            onChange={e => setBody(e.target.value)}
                            required
                            disabled={isSaving}
                            rows={8}
                            className="w-full rounded-[10px] border border-apple-separator/60 px-3.5 py-2.5 text-[14px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-apple-blue/30 focus:border-apple-blue disabled:opacity-60"
                        />
                    </div>
                    <div className="flex justify-end pt-2">
                        <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar Modelo'}</Button>
                    </div>
                </form>
            </Card>
        </div>
    );
};

export default NotificationSettings;
