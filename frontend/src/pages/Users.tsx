import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { ROLE_INFO } from '../lib/permissions';
import { useAuth } from '../context/AuthContext';
import { Role, User } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { PageHeader } from '../components/ui/Common';
import { IconUsers, IconPlus, IconEdit, IconTrash } from '../components/ui/Icons';

/** Nome do papel como aparece para as pessoas (ex.: "Operador" → "Solicitante") */
const roleLabel = (role?: string) => (role && ROLE_INFO[role]?.label) || role || '-';

const UserForm: React.FC<{ user?: User; onSave: (data: Omit<User, 'id'> | User) => Promise<void>; onCancel: () => void; }> = ({ user, onSave, onCancel }) => {
    const [name, setName] = useState(user?.name || '');
    const [username, setUsername] = useState(user?.username || '');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState(user?.role || Role.Operator);
    const [email, setEmail] = useState((user as any)?.email || '');
    const [phone, setPhone] = useState((user as any)?.phone || '');
    const { patrimonySectors } = useData();
    const [meusSetores, setMeusSetores] = useState<string[]>(((user as any)?.patrimonySectors || []).map((s: any) => String(s?.id || s?._id || s)));
    const [filtroSetor, setFiltroSetor] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user && !password) {
            toast.error('Informe uma senha para o novo usuário.');
            return;
        }
        
        setIsSaving(true);
        try {
            const baseData = { name, username, role, email: email.trim(), phone: phone.trim(), patrimonySectors: meusSetores };
            const userData = user ? { ...user, ...baseData } : { ...baseData, password };
            await onSave(userData);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <Input id="user-name" label="Nome completo" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} autoFocus />
            <Input id="user-username" label="Usuário (login)" value={username} onChange={e => setUsername(e.target.value)} required disabled={isSaving} autoComplete="off"
                hint="Usado para entrar no sistema. Sem espaços, ex.: maria.souza" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="E-mail (opcional)" type="email" value={email} onChange={e => setEmail(e.target.value)} disabled={isSaving}
                    hint="Recebe o aviso quando o pedido for autorizado" placeholder="nome@americanobatista.com.br" />
                <Input label="WhatsApp (opcional)" type="tel" value={phone} onChange={e => setPhone(e.target.value)} disabled={isSaving}
                    hint="Para o almoxarifado avisar pelo WhatsApp" placeholder="(81) 99999-9999" />
            </div>
            {!user && (
                <Input id="user-password" label="Senha" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={isSaving} autoComplete="new-password" />
            )}
            <Select id="user-role" label="Perfil de acesso" value={role} onChange={e => setRole(e.target.value as Role)} required disabled={isSaving}>
                {Object.entries(ROLE_INFO).map(([valor, info]) => (
                    <option key={valor} value={valor}>{info.label} — {info.description}</option>
                ))}
            </Select>
            <fieldset className="rounded-xl border border-gray-200 p-3" data-testid="setores-patrimonio">
                <legend className="px-1 text-sm font-bold text-gray-700">Setores de patrimônio sob responsabilidade <span className="font-normal text-gray-500">(opcional)</span></legend>
                <p className="mb-2 text-xs text-gray-500">O usuário passa a ver os bens desses setores em <b>Meus bens</b> e pode pedir a movimentação deles.</p>
                {patrimonySectors.length > 8 && <input value={filtroSetor} onChange={(e) => setFiltroSetor(e.target.value)} placeholder="Filtrar setores..." className="field mb-2 w-full" />}
                <div className="max-h-44 space-y-1 overflow-y-auto">
                    {patrimonySectors.filter((s) => !filtroSetor || s.name.toLowerCase().includes(filtroSetor.toLowerCase())).map((s) => (
                        <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
                            <input type="checkbox" className="accent-primary-600" checked={meusSetores.includes(s.id)} disabled={isSaving}
                                onChange={(e) => setMeusSetores((m) => e.target.checked ? [...m, s.id] : m.filter((x) => x !== s.id))} />
                            {s.name}
                        </label>
                    ))}
                    {patrimonySectors.length === 0 && <p className="text-xs text-gray-500">Nenhum setor de patrimônio cadastrado ainda.</p>}
                </div>
                {meusSetores.length > 0 && <p className="mt-2 text-xs font-semibold text-primary-700">{meusSetores.length} setor(es) selecionado(s)</p>}
            </fieldset>
            <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" loading={isSaving}>Salvar</Button>
            </div>
        </form>
    );
};

const PasswordForm: React.FC<{ onSave: (password: string) => Promise<void>; onCancel: () => void; }> = ({ onSave, onCancel }) => {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            toast.error('As senhas não coincidem.');
            return;
        }
        if (password.length < 4) {
             toast.error('A senha deve ter pelo menos 4 caracteres.');
             return;
        }
        setIsSaving(true);
        try {
            await onSave(password);
        } finally {
            setIsSaving(false);
        }
    };
    
    return (
         <form onSubmit={handleSubmit} className="space-y-4">
            <Input id="new-password" label="Nova senha" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={isSaving} autoComplete="new-password" autoFocus hint="Mínimo de 4 caracteres." />
            <Input id="confirm-password" label="Confirmar nova senha" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required disabled={isSaving} autoComplete="new-password" />
             <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" loading={isSaving}>Salvar senha</Button>
            </div>
        </form>
    )
}

const DeleteConfirmationModal: React.FC<{
    user: User | null;
    onClose: () => void;
    onConfirm: (userId: string) => Promise<void>;
    currentUser: User | null;
}> = ({ user, onClose, onConfirm, currentUser }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (user) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
            if (user.id === currentUser?.id) {
                setError("Você não pode excluir seu próprio usuário.");
            }
        }
    }, [user, currentUser]);

    if (!user) return null;

    const handleConfirm = async () => {
        setError('');
        if (user.id === currentUser?.id) {
            setError("Você não pode excluir seu próprio usuário.");
            return;
        }
        if (confirmationText.toLowerCase() !== user.name.toLowerCase()) {
            setError('O nome do usuário não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(user.id);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    const isCurrentUser = user.id === currentUser?.id;

    return (
        <Modal isOpen={!!user} onClose={onClose} title="Excluir usuário?">
            <div className="space-y-4">
                <p className="text-gray-800">
                    Tem certeza que deseja excluir permanentemente o usuário <strong>{user.name}</strong>?
                </p>
                <p className="text-sm text-gray-600">
                    Esta ação é <strong className="text-red-600">irreversível</strong>.
                </p>
                
                {!isCurrentUser && (
                    <>
                        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                            <p className="text-sm font-medium text-yellow-800">
                                Para confirmar, digite o nome completo do usuário abaixo:
                            </p>
                        </div>
                        <Input
                            value={confirmationText}
                            onChange={(e) => setConfirmationText(e.target.value)}
                            placeholder={user.name}
                            disabled={isDeleting}
                        />
                    </>
                )}
                
                {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
                
                <div className="flex justify-end space-x-2 pt-4">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>
                        Cancelar
                    </Button>
                    {!isCurrentUser && (
                        <Button
                            type="button"
                            variant="danger"
                            onClick={handleConfirm}
                            disabled={isDeleting || confirmationText.toLowerCase() !== user.name.toLowerCase()}
                        >
                            {isDeleting ? 'Excluindo...' : 'Eu entendo, excluir este usuário'}
                        </Button>
                    )}
                </div>
            </div>
        </Modal>
    );
};

const Users: React.FC = () => {
    const { user: currentUser } = useAuth();
    const { users, addUser, updateUser, deleteUser, updateUserPassword } = useData();
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState<User | undefined>(undefined);
    const [deletingUser, setDeletingUser] = useState<User | null>(null);

    const handleSaveUser = async (userData: Omit<User, 'id'> | User) => {
        if ('id' in userData) {
            await updateUser(userData);
        } else {
            await addUser(userData);
        }
        closeUserModal();
    };

    const handleSavePassword = async (password: string) => {
        if (selectedUser) {
            await updateUserPassword(selectedUser.id, password);
            toast.success(`Senha de ${selectedUser.name} redefinida.`);
        }
        closePasswordModal();
    };

    const handleConfirmDelete = async (userId: string) => {
        await deleteUser(userId);
    };

    const openAddModal = () => {
        setSelectedUser(undefined);
        setIsUserModalOpen(true);
    };

    const openEditModal = (user: User) => {
        setSelectedUser(user);
        setIsUserModalOpen(true);
    };
    
    const openPasswordModal = (user: User) => {
        setSelectedUser(user);
        setIsPasswordModalOpen(true);
    };

    const closeUserModal = () => setIsUserModalOpen(false);
    const closePasswordModal = () => setIsPasswordModalOpen(false);


    const iconBtn = 'inline-flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 transition-colors';
    const Actions: React.FC<{ user: User }> = ({ user }) => (
        <div className="flex flex-wrap items-center justify-end gap-1">
            <Button size="sm" variant="outline" onClick={() => openPasswordModal(user)}>Redefinir senha</Button>
            <button onClick={() => openEditModal(user)} className={`${iconBtn} hover:bg-gray-100 hover:text-primary-700`} title="Editar" aria-label={`Editar ${user.name}`}><IconEdit className="h-4 w-4" /></button>
            {user.id !== currentUser?.id && (
                <button onClick={() => setDeletingUser(user)} className={`${iconBtn} hover:bg-red-50 hover:text-red-600`} title="Excluir" aria-label={`Excluir ${user.name}`}><IconTrash className="h-4 w-4" /></button>
            )}
        </div>
    );

    return (
        <div>
            <PageHeader title="Usuários" subtitle="Quem acessa o sistema e o que cada perfil pode fazer." icon={<IconUsers />}
                actions={<Button icon={<IconPlus className="h-4 w-4" />} onClick={openAddModal}>Novo usuário</Button>} />

            {/* Computador: tabela */}
            <Card className="hidden md:block">
                <div className="overflow-x-auto">
                    <table className="table-base">
                        <thead>
                            <tr>
                                <th scope="col">Nome</th>
                                <th scope="col">Usuário (login)</th>
                                <th scope="col">Perfil</th>
                                <th scope="col" className="!text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {users.map(user => (
                                <tr key={user.id}>
                                    <td className="font-medium text-gray-900">{user.name}{user.id === currentUser?.id && <span className="ml-2 text-xs font-normal text-gray-600">(você)</span>}</td>
                                    <td className="font-mono text-sm">{user.username}</td>
                                    <td><Badge variant={user.role === 'Admin' ? 'primary' : 'secondary'}>{roleLabel(user.role)}</Badge>
                                        <p className="mt-1 text-xs text-gray-600">{ROLE_INFO[user.role]?.description}</p></td>
                                    <td><Actions user={user} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Celular: cartões */}
            <div className="md:hidden space-y-3">
                {users.map(user => (
                    <Card key={user.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <h3 className="font-bold text-gray-900 break-words">{user.name}{user.id === currentUser?.id && <span className="ml-2 text-xs font-normal text-gray-600">(você)</span>}</h3>
                                <p className="text-sm text-gray-600 font-mono">{user.username}</p>
                            </div>
                            <Badge variant={user.role === 'Admin' ? 'primary' : 'secondary'}>{roleLabel(user.role)}</Badge>
                        </div>
                        <div className="mt-3 border-t border-gray-100 pt-3"><Actions user={user} /></div>
                    </Card>
                ))}
            </div>

            <Modal isOpen={isUserModalOpen} onClose={closeUserModal} title={selectedUser ? 'Editar usuário' : 'Novo usuário'}>
                <UserForm user={selectedUser} onSave={handleSaveUser} onCancel={closeUserModal} />
            </Modal>

            <Modal isOpen={isPasswordModalOpen} onClose={closePasswordModal} title="Redefinir senha" subtitle={selectedUser?.name}>
                <PasswordForm onSave={handleSavePassword} onCancel={closePasswordModal} />
            </Modal>

            <DeleteConfirmationModal
                user={deletingUser}
                onClose={() => setDeletingUser(null)}
                onConfirm={handleConfirmDelete}
                currentUser={currentUser}
            />
        </div>
    );
};

export default Users;