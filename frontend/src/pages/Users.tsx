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
            toast.error('A senha é obrigatória para novos usuários.');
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
            <Input label="Nome Completo" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving}/>
            <Input label="Nome de Utilizador" value={username} onChange={e => setUsername(e.target.value)} required disabled={isSaving}/>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="E-mail (opcional)" type="email" value={email} onChange={e => setEmail(e.target.value)} disabled={isSaving}
                    hint="Recebe o aviso quando o pedido for autorizado" placeholder="nome@americanobatista.com.br" />
                <Input label="WhatsApp (opcional)" type="tel" value={phone} onChange={e => setPhone(e.target.value)} disabled={isSaving}
                    hint="Para o almoxarifado avisar pelo WhatsApp" placeholder="(81) 99999-9999" />
            </div>
            {!user && (
                <Input label="Senha" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={isSaving}/>
            )}
            <Select label="Nível de Acesso" value={role} onChange={e => setRole(e.target.value as Role)} required disabled={isSaving}>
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
                <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar'}</Button>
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
            alert('As senhas não coincidem.');
            return;
        }
        if (password.length < 4) {
             alert('A senha deve ter pelo menos 4 caracteres.');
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
            <Input label="Nova Senha" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={isSaving}/>
            <Input label="Confirmar Nova Senha" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required disabled={isSaving}/>
             <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar Senha'}</Button>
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
        <Modal isOpen={!!user} onClose={onClose} title="Confirmar Exclusão">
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


    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800">Gerenciamento de Usuários</h1>
                <Button onClick={openAddModal}>Novo Usuário</Button>
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nome</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Username</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nível</th>
                                    <th scope="col" className="relative px-6 py-3">
                                        <span className="sr-only">Ações</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {users.map(user => (
                                    <tr key={user.id}>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.name}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{user.username}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{user.role}</td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                                            <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openPasswordModal(user)}>Resetar Senha</Button>
                                            <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openEditModal(user)}>Editar</Button>
                                            <Button variant="danger" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => setDeletingUser(user)}>Excluir</Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden space-y-4">
                {users.map(user => (
                    <Card key={user.id}>
                        <div className="p-4">
                            <h3 className="font-bold text-lg text-gray-900">{user.name}</h3>
                            <p className="text-sm text-gray-500">@{user.username}</p>
                            <p className="text-sm text-gray-600 font-semibold mt-1">Nível: {user.role}</p>
                            <div className="mt-4 pt-4 border-t border-gray-200 flex flex-wrap gap-2">
                                <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openPasswordModal(user)}>Resetar Senha</Button>
                                <Button variant="secondary" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => openEditModal(user)}>Editar</Button>
                                <Button variant="danger" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={() => setDeletingUser(user)}>Excluir</Button>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            <Modal isOpen={isUserModalOpen} onClose={closeUserModal} title={selectedUser ? 'Editar Usuário' : 'Adicionar Usuário'}>
                <UserForm user={selectedUser} onSave={handleSaveUser} onCancel={closeUserModal} />
            </Modal>
            
            <Modal isOpen={isPasswordModalOpen} onClose={closePasswordModal} title={`Resetar senha para ${selectedUser?.name}`}>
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