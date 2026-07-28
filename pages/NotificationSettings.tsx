import React, { useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { getNotificationSettings, updateNotificationSettings } from '../lib/api';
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
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        getNotificationSettings()
            .then(data => {
                setSubject(data.orderCreatedSubject);
                setBody(data.orderCreatedBody);
            })
            .catch(() => toast.error('Não foi possível carregar as configurações de notificação.'))
            .finally(() => setIsLoading(false));
    }, []);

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
