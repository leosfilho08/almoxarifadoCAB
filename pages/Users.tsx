import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Role, User } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { Pagination } from '../components/ui/Pagination';

const UserForm: React.FC<{ user?: User; onSave: (data: Omit<User, 'id'> | User) => Promise<void>; onCancel: () => void; }> = ({ user, onSave, onCancel }) => {
    const { patrimonySectors } = useData();
    const [name, setName] = useState(user?.name || '');
    const [username, setUsername] = useState(user?.username || '');
    const [email, setEmail] = useState(user?.email || '');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState(user?.role || Role.Operator);
    const [patrimonySector, setPatrimonySector] = useState(user?.patrimonySector?.id || '');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user && !password) {
            alert('A senha é obrigatória para novos usuários.');
            return;
        }
        setIsSaving(true);
        try {
            const baseData = { name, username, role, email, patrimonySector: patrimonySector || null };
            const userData = user ? { ...user, ...baseData } : { ...baseData, password };
            await onSave(userData as Omit<User, 'id'> | User);
        } finally {
            setIsSaving(false);
        }
    };

    const patrimonySectorOptions = [
        { value: '', label: 'Nenhum setor vinculado' },
        ...[...patrimonySectors].sort((a, b) => a.name.localeCompare(b.name)).map(s => ({ value: s.id, label: s.name })),
    ];

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <Input label="Nome Completo" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving}/>
            <Input label="Nome de Utilizador" value={username} onChange={e => setUsername(e.target.value)} required disabled={isSaving}/>
            <Input
                label="E-mail"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="usuario@empresa.com.br"
                disabled={isSaving}
            />
            <p className="text-[11px] text-gray-500 -mt-3">Usado para notificações do sistema (ex: novos pedidos, se for Admin).</p>
            {!user && (
                <Input label="Senha" type="password" value={password} onChange={e => setPassword(e.target.value)} required disabled={isSaving}/>
            )}
            <Select label="Nível de Acesso" value={role} onChange={e => setRole(e.target.value as Role)} required disabled={isSaving}>
                <option value={Role.Operator}>Operador</option>
                <option value={Role.Admin}>Admin</option>
            </Select>
            <SearchableSelect
                label="Setor de Patrimônio"
                value={patrimonySector}
                onChange={setPatrimonySector}
                options={patrimonySectorOptions}
                disabled={isSaving}
            />
            <p className="text-[11px] text-gray-500 -mt-3">Define quais patrimônios este usuário enxerga e gerencia na aba Patrimônios (relevante para Operadores).</p>
            <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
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
             <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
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
            <div className="space-y-5">
                <div className="p-4 bg-apple-red/6 rounded-xl">
                    <p className="text-[14px] text-gray-900">
                        Tem certeza que deseja excluir permanentemente o usuário <span className="font-semibold text-apple-red">{user.name}</span>?
                    </p>
                    <p className="text-[13px] text-gray-600 mt-1">Esta ação é <span className="font-semibold text-apple-red">irreversível</span>.</p>
                </div>
                
                {!isCurrentUser && (
                    <div className="space-y-2">
                        <p className="text-[13px] text-gray-600">Para confirmar, digite o nome completo do usuário:</p>
                        <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={user.name} disabled={isDeleting} />
                    </div>
                )}
                
                {error && <p className="text-[13px] text-apple-red font-medium">{error}</p>}
                
                <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>Cancelar</Button>
                    {!isCurrentUser && (
                        <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== user.name.toLowerCase()}>
                            {isDeleting ? 'Excluindo...' : 'Excluir Usuário'}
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
    const [currentPage, setCurrentPage] = useState(1);
    const USERS_PER_PAGE = 10;

    const totalPages = Math.ceil(users.length / USERS_PER_PAGE);
    const paginatedUsers = users.slice((currentPage - 1) * USERS_PER_PAGE, currentPage * USERS_PER_PAGE);
    if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(1);
    }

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

    const openAddModal = () => { setSelectedUser(undefined); setIsUserModalOpen(true); };
    const openEditModal = (user: User) => { setSelectedUser(user); setIsUserModalOpen(true); };
    const openPasswordModal = (user: User) => { setSelectedUser(user); setIsPasswordModalOpen(true); };
    const closeUserModal = () => setIsUserModalOpen(false);
    const closePasswordModal = () => setIsPasswordModalOpen(false);

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Usuários</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Gerencie os acessos ao sistema.</p>
                </div>
                <Button onClick={openAddModal}>
                    <svg className="h-4 w-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    Novo Usuário
                </Button>
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-apple-separator/50">
                            <thead className="bg-apple-bg/50">
                                <tr>
                                    <th scope="col" className="px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Nome</th>
                                    <th scope="col" className="px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Username</th>
                                    <th scope="col" className="px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Nível</th>
                                    <th scope="col" className="px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Setor de Patrimônio</th>
                                    <th scope="col" className="relative px-5 py-3.5"><span className="sr-only">Ações</span></th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-apple-separator/30">
                                {paginatedUsers.map(user => (
                                    <tr key={user.id} className="hover:bg-apple-hover transition-colors group">
                                        <td className="px-5 py-4 whitespace-nowrap text-[14px] font-medium text-gray-900">{user.name}</td>
                                        <td className="px-5 py-4 whitespace-nowrap text-[13px] text-gray-600">
                                            {user.username}
                                            {user.email && <div className="text-[11px] text-gray-400">{user.email}</div>}
                                        </td>
                                        <td className="px-5 py-4 whitespace-nowrap">
                                            <span className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md ${user.role === Role.Admin ? 'bg-apple-blue/10 text-apple-blue' : 'bg-gray-50 text-gray-600'}`}>
                                                {user.role}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 whitespace-nowrap text-[13px] text-gray-600 max-w-[180px] truncate" title={user.patrimonySector?.name}>
                                            {user.role === Role.Admin ? '—' : (user.patrimonySector?.name || <span className="text-apple-orange">Não vinculado</span>)}
                                        </td>
                                        <td className="px-5 py-4 whitespace-nowrap text-right">
                                            <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-gray-600 hover:bg-apple-hover transition-all" onClick={() => openPasswordModal(user)}>Resetar Senha</button>
                                                <button className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-apple-blue hover:bg-apple-blue/10 transition-all" onClick={() => openEditModal(user)}>Editar</button>
                                                <button className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-apple-red hover:bg-apple-red/10 transition-all" onClick={() => setDeletingUser(user)}>Excluir</button>
                                            </div>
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
                {paginatedUsers.map(user => (
                    <Card key={user.id} className="p-5">
                        <h3 className="font-semibold text-[15px] text-gray-900">{user.name}</h3>
                        <p className="text-[13px] text-gray-600">@{user.username}</p>
                        <span className={`inline-block mt-2 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md ${user.role === Role.Admin ? 'bg-apple-blue/10 text-apple-blue' : 'bg-gray-50 text-gray-600'}`}>
                            {user.role}
                        </span>
                        {user.role === Role.Operator && (
                            <p className="mt-2 text-[12px] text-gray-500">
                                Setor: {user.patrimonySector?.name || <span className="text-apple-orange font-medium">Não vinculado</span>}
                            </p>
                        )}
                        <div className="mt-4 pt-4 border-t border-apple-separator/30 flex flex-wrap gap-2">
                            <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-gray-600 bg-gray-50 hover:bg-gray-200 transition-all" onClick={() => openPasswordModal(user)}>Resetar Senha</button>
                            <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-blue hover:bg-apple-blue/10 transition-all" onClick={() => openEditModal(user)}>Editar</button>
                            <button className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-red hover:bg-apple-red/10 transition-all" onClick={() => setDeletingUser(user)}>Excluir</button>
                        </div>
                    </Card>
                ))}
            </div>

            <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                itemsPerPage={USERS_PER_PAGE}
                totalItems={users.length}
            />

            <Modal isOpen={isUserModalOpen} onClose={closeUserModal} title={selectedUser ? 'Editar Usuário' : 'Adicionar Usuário'}>
                <UserForm user={selectedUser} onSave={handleSaveUser} onCancel={closeUserModal} />
            </Modal>
            
            <Modal isOpen={isPasswordModalOpen} onClose={closePasswordModal} title={`Resetar senha para ${selectedUser?.name}`}>
                <PasswordForm onSave={handleSavePassword} onCancel={closePasswordModal} />
            </Modal>

            <DeleteConfirmationModal user={deletingUser} onClose={() => setDeletingUser(null)} onConfirm={handleConfirmDelete} currentUser={currentUser} />
        </div>
    );
};

export default Users;