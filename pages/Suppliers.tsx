
import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import type { Supplier } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';

const SupplierForm: React.FC<{ supplier?: Supplier; onSave: (supplier: Omit<Supplier, 'id'> | Supplier) => Promise<void>; onCancel: () => void; }> = ({ supplier, onSave, onCancel }) => {
    const [name, setName] = useState(supplier?.name || '');
    const [cnpj, setCnpj] = useState(supplier?.cnpj || '');
    const [contactPerson, setContactPerson] = useState(supplier?.contactPerson || '');
    const [phone, setPhone] = useState(supplier?.phone || '');
    const [email, setEmail] = useState(supplier?.email || '');
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const supplierData = { name, cnpj, contactPerson, phone, email };
            await onSave(supplier ? { ...supplier, ...supplierData } : supplierData);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Dados do Fornecedor</p>
                <Input label="Nome da Empresa / Razão Social" value={name} onChange={e => setName(e.target.value)} required disabled={isSaving} placeholder="Ex: Papelaria Modelo Ltda" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input label="CNPJ" value={cnpj} onChange={e => setCnpj(e.target.value)} placeholder="00.000.000/0000-00" disabled={isSaving} />
                    <Input label="Pessoa de Contato" value={contactPerson} onChange={e => setContactPerson(e.target.value)} required disabled={isSaving} placeholder="Nome do representante" />
                </div>
            </div>

            <div className="space-y-4 pt-2">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Canais de Comunicação</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input label="Telefone / WhatsApp" type="tel" value={phone} onChange={e => setPhone(e.target.value)} required disabled={isSaving} placeholder="(00) 00000-0000" />
                    <Input label="E-mail Corporativo" type="email" value={email} onChange={e => setEmail(e.target.value)} required disabled={isSaving} placeholder="contato@empresa.com.br" />
                </div>
            </div>

            <div className="flex justify-end items-center gap-3 pt-4 border-t border-apple-separator/50">
                <Button type="button" variant="secondary" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
                <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : 'Salvar Registro'}</Button>
            </div>
        </form>
    );
};

const DeleteConfirmationModal: React.FC<{
    supplier: Supplier | null;
    onClose: () => void;
    onConfirm: (supplierId: string) => Promise<void>;
}> = ({ supplier, onClose, onConfirm }) => {
    const [confirmationText, setConfirmationText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (supplier) {
            setConfirmationText('');
            setError('');
            setIsDeleting(false);
        }
    }, [supplier]);

    if (!supplier) return null;

    const handleConfirm = async () => {
        setError('');
        if (confirmationText.toLowerCase() !== supplier.name.toLowerCase()) {
            setError('O nome do fornecedor não corresponde.');
            return;
        }
        setIsDeleting(true);
        try {
            await onConfirm(supplier.id);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido.');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={!!supplier} onClose={onClose} title="Confirmar Exclusão">
            <div className="space-y-5">
                <div className="p-4 bg-apple-red/6 rounded-xl">
                    <p className="text-[14px] text-gray-900">
                        A exclusão do fornecedor <span className="font-semibold text-apple-red">{supplier.name}</span> é permanente e pode afetar o histórico de entradas.
                    </p>
                </div>
                <div className="space-y-2">
                    <p className="text-[13px] text-gray-600">Confirme o nome para excluir:</p>
                    <Input value={confirmationText} onChange={(e) => setConfirmationText(e.target.value)} placeholder={supplier.name} disabled={isDeleting} />
                </div>
                {error && <p className="text-[13px] text-apple-red font-medium">{error}</p>}
                <div className="flex justify-end gap-3 pt-4 border-t border-apple-separator/50">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>Cancelar</Button>
                    <Button type="button" variant="danger" onClick={handleConfirm} disabled={isDeleting || confirmationText.toLowerCase() !== supplier.name.toLowerCase()}>
                        {isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

const Suppliers: React.FC = () => {
    const { suppliers, addSupplier, updateSupplier, deleteSupplier } = useData();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<Supplier | undefined>(undefined);
    const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const SUPPLIERS_PER_PAGE = 10;

    const filteredSuppliers = suppliers.filter(s => {
        const term = searchTerm.toLowerCase();
        return (
            s.name.toLowerCase().includes(term) ||
            (s.cnpj || '').toLowerCase().includes(term) ||
            (s.contactPerson || '').toLowerCase().includes(term) ||
            (s.email || '').toLowerCase().includes(term)
        );
    });

    const totalPages = Math.ceil(filteredSuppliers.length / SUPPLIERS_PER_PAGE);
    const paginatedSuppliers = filteredSuppliers.slice((currentPage - 1) * SUPPLIERS_PER_PAGE, currentPage * SUPPLIERS_PER_PAGE);
    if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(1);
    }

    const handleSave = async (supplierData: Omit<Supplier, 'id'> | Supplier) => {
        if ('id' in supplierData) {
            await updateSupplier(supplierData);
        } else {
            await addSupplier(supplierData);
        }
        setIsModalOpen(false);
        setEditingSupplier(undefined);
    };
    
    const handleConfirmDelete = async (supplierId: string) => {
        await deleteSupplier(supplierId);
    };

    const openAddModal = () => {
        setEditingSupplier(undefined);
        setIsModalOpen(true);
    };

    const openEditModal = (supplier: Supplier) => {
        setEditingSupplier(supplier);
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Fornecedores</h1>
                    <p className="text-[15px] text-gray-600 mt-1">Cadastro e gestão de fornecedores.</p>
                </div>
                <Button onClick={openAddModal}>
                    <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    Novo Fornecedor
                </Button>
            </div>

            <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                </div>
                <Input
                    placeholder="Buscar por nome, CNPJ, contato ou e-mail..."
                    value={searchTerm}
                    onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                    className="pl-10"
                />
            </div>

            {/* Desktop Table View */}
            <div className="hidden lg:block">
                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-apple-separator/50">
                            <thead className="bg-apple-bg/50">
                                <tr>
                                    <th scope="col" className="w-1/4 px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Identificação</th>
                                    <th scope="col" className="w-1/4 px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Contato</th>
                                    <th scope="col" className="w-1/4 px-5 py-3.5 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider">E-mail</th>
                                    <th scope="col" className="w-1/4 px-5 py-3.5 text-right text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-apple-separator/30">
                                {paginatedSuppliers.map(supplier => (
                                    <tr key={supplier.id} className="hover:bg-apple-hover transition-colors group">
                                        <td className="px-5 py-4">
                                            <div className="text-[14px] font-medium text-gray-900 truncate" title={supplier.name}>{supplier.name}</div>
                                            <div className="text-[11px] text-gray-500 font-mono mt-0.5">{supplier.cnpj || 'CNPJ não informado'}</div>
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="text-[13px] text-gray-900 font-medium">{supplier.contactPerson}</div>
                                            <div className="text-[12px] text-apple-blue font-medium mt-0.5">{supplier.phone}</div>
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="text-[13px] text-gray-600 truncate" title={supplier.email}>{supplier.email}</div>
                                        </td>
                                        <td className="px-5 py-4 whitespace-nowrap text-right">
                                            <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => openEditModal(supplier)} className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-blue hover:bg-apple-blue/10 transition-all">Editar</button>
                                                <button onClick={() => setDeletingSupplier(supplier)} className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-apple-red hover:bg-apple-red/10 transition-all">Excluir</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filteredSuppliers.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-5 py-10 text-center text-[13px] text-gray-500">Nenhum fornecedor encontrado.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>

            {/* Mobile/Tablet View */}
            <div className="lg:hidden space-y-4">
                {filteredSuppliers.length === 0 && (
                    <p className="text-center text-[13px] text-gray-500 py-10">Nenhum fornecedor encontrado.</p>
                )}
                {paginatedSuppliers.map(supplier => (
                    <Card key={supplier.id} className="p-5">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <h3 className="font-semibold text-[15px] text-gray-900">{supplier.name}</h3>
                                <p className="text-[11px] text-gray-500 font-mono">{supplier.cnpj || 'Sem CNPJ'}</p>
                            </div>
                            <div className="flex gap-1">
                                <button onClick={() => openEditModal(supplier)} className="p-2 rounded-lg text-apple-blue hover:bg-apple-blue/10 transition-all">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                                </button>
                                <button onClick={() => setDeletingSupplier(supplier)} className="p-2 rounded-lg text-apple-red hover:bg-apple-red/10 transition-all">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2 border-t border-apple-separator/30 pt-3">
                            <p className="text-[13px] text-gray-600">{supplier.contactPerson}</p>
                            <p className="text-[13px] text-apple-blue font-medium">{supplier.phone}</p>
                            <p className="text-[13px] text-gray-600">{supplier.email}</p>
                        </div>
                    </Card>
                ))}
            </div>

            <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                itemsPerPage={SUPPLIERS_PER_PAGE}
                totalItems={filteredSuppliers.length}
            />

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingSupplier ? 'Atualizar Fornecedor' : 'Cadastrar Novo Fornecedor'}>
                <SupplierForm supplier={editingSupplier} onSave={handleSave} onCancel={() => setIsModalOpen(false)} />
            </Modal>

            <DeleteConfirmationModal
                supplier={deletingSupplier}
                onClose={() => setDeletingSupplier(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
};

export default Suppliers;
