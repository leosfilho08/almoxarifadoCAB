import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { changePassword } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { cn } from './ui/cn';

/** Indicador simples de força, igual às regras do servidor. */
const forca = (senha: string, usuario = '') => {
    const regras = [
        { ok: senha.length >= 8, texto: 'Pelo menos 8 caracteres' },
        { ok: /[a-zA-Z]/.test(senha) && /\d/.test(senha), texto: 'Letras e números' },
        { ok: !!senha && !senha.toLowerCase().includes(usuario.toLowerCase()), texto: 'Não conter o nome de usuário' },
    ];
    return regras;
};

/**
 * Troca de senha. Quando "obrigatoria", aparece logo após o login com senha padrão ou fraca
 * (ex.: admin/admin) e não pode ser fechada até a senha ser trocada.
 */
export const ChangePasswordModal: React.FC<{ isOpen: boolean; obrigatoria?: boolean; onClose?: () => void }> = ({ isOpen, obrigatoria, onClose }) => {
    const { user, markPasswordChanged, logout } = useAuth();
    const [atual, setAtual] = useState('');
    const [nova, setNova] = useState('');
    const [confirma, setConfirma] = useState('');
    const [salvando, setSalvando] = useState(false);
    const regras = forca(nova, user?.username || '');
    const valida = regras.every((r) => r.ok) && nova === confirma && !!atual;

    const salvar = async () => {
        if (!valida) return;
        setSalvando(true);
        try {
            await changePassword(atual, nova);
            toast.success('Senha alterada. Use a nova senha nos próximos acessos.');
            markPasswordChanged();
            setAtual(''); setNova(''); setConfirma('');
            onClose?.();
        } catch (e: any) {
            toast.error(e.message || 'Não foi possível alterar a senha.');
        } finally { setSalvando(false); }
    };

    return (
        <Modal isOpen={isOpen} onClose={obrigatoria ? () => undefined : (onClose || (() => undefined))} size="sm"
            title={obrigatoria ? 'Troque a sua senha para continuar' : 'Alterar senha'}
            subtitle={obrigatoria ? 'Sua senha atual é a padrão ou é fraca demais para proteger o sistema.' : undefined}
            footer={<div className="flex justify-between gap-2">
                {obrigatoria ? <Button variant="ghost" onClick={logout}>Sair</Button> : <Button variant="secondary" onClick={onClose}>Cancelar</Button>}
                <Button onClick={salvar} loading={salvando} disabled={!valida}>Salvar nova senha</Button>
            </div>}>
            <div className="space-y-4">
                <Input label="Senha atual" type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" autoFocus />
                <Input label="Nova senha" type="password" value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" />
                <ul className="space-y-1 text-xs">
                    {regras.map((r) => (
                        <li key={r.texto} className={cn('flex items-center gap-2', r.ok ? 'text-emerald-700' : 'text-gray-500')}>
                            <span className={cn('inline-block h-2 w-2 rounded-full', r.ok ? 'bg-emerald-500' : 'bg-gray-300')} />{r.texto}
                        </li>
                    ))}
                </ul>
                <Input label="Confirme a nova senha" type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} autoComplete="new-password"
                    onKeyDown={(e) => { if (e.key === 'Enter') salvar(); }} />
                {confirma && confirma !== nova && <p className="-mt-2 text-xs font-semibold text-rose-600">As senhas não conferem.</p>}
            </div>
        </Modal>
    );
};
