
import React, { useState, useEffect, useMemo } from 'react';
import { Pagination, usePagination, PageBar, usePerPage } from '../components/ui/Pagination';
import { useDebounced } from '../components/ui/Common';
import { IconSearch, IconMapPin } from '../components/ui/Icons';
import { normalize } from '../lib/format';
import { useData } from '../context/DataContext';
import type { Supplier } from '../types';
import toast from 'react-hot-toast';
import { lookupCnpj } from '../lib/api';
import { linkGoogleMapsLugar } from '../lib/roteiro';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { CompletarEnderecosModal } from '../components/CompletarEnderecosModal';

// --- Icons para o formulário ---
const IconBuilding = () => (
    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10V11a1 1 0 011-1h2a1 1 0 011 1v10" /></svg>
);
const IconUser = () => (
    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
);
const IconPhone = () => (
    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
);
const IconMail = () => (
    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
);
const IconID = () => (
    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" /></svg>
);

const SupplierForm: React.FC<{ supplier?: Supplier; onSave: (supplier: Omit<Supplier, 'id'> | Supplier) => Promise<void>; onCancel: () => void; }> = ({ supplier, onSave, onCancel }) => {
    const [name, setName] = useState(supplier?.name || '');
    const [tradeName, setTradeName] = useState(supplier?.tradeName || '');
    const [cnpj, setCnpj] = useState(supplier?.cnpj || '');
    const [contactPerson, setContactPerson] = useState(supplier?.contactPerson || '');
    const [phone, setPhone] = useState(supplier?.phone || '');
    const [email, setEmail] = useState(supplier?.email || '');
    const [address, setAddress] = useState(supplier?.address || '');
    const [buscando, setBuscando] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const supplierData = { name,
            tradeName, cnpj, contactPerson, phone, email, address: address.trim() };
            await onSave(supplier ? { ...supplier, ...supplierData } : supplierData);
        } finally {
            setIsSaving(false);
        }
    };

    /** Puxa o endereço (e o que estiver faltando) da base pública do CNPJ. */
    const buscarEndereco = async () => {
        const digitos = cnpj.replace(/\D/g, '');
        if (digitos.length !== 14) { toast.error('Digite o CNPJ completo (14 números) para buscar o endereço.'); return; }
        setBuscando(true);
        try {
            const r: any = await lookupCnpj(digitos);
            if (!r.found || !r.address) { toast.error(r.message || 'A consulta não trouxe o endereço. Digite manualmente.'); return; }
            setAddress(r.address);
            if (!tradeName && r.tradeName) setTradeName(r.tradeName);
            toast.success('Endereço preenchido — confira antes de salvar.');
        } catch (e: any) { toast.error(e.message || 'Consulta indisponível.'); } finally { setBuscando(false); }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="bg-gray-50/50 p-4 rounded-lg border border-gray-100 space-y-4">
                <h4 className="text-xs font-bold text-primary-700 uppercase tracking-wider flex items-center gap-2">
                    <IconBuilding /> Dados do Fornecedor
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                        <Input 
                            label="Nome da Empresa / Razão Social" 
                            value={name} 
                            onChange={e => setName(e.target.value)} 
                            required 
                            disabled={isSaving} 
                            placeholder="Ex: Papelaria Modelo Ltda"
                        />
                    </div>
                    <div className="md:col-span-2">
                        <Input
                            label="Nome Fantasia"
                            value={tradeName}
                            onChange={e => setTradeName(e.target.value)}
                            disabled={isSaving}
                            placeholder="Ex: Papelaria Modelo (nome pelo qual é conhecida)"
                            hint="Aparece nas listas e na busca; é preenchido automaticamente ao importar NF-e ou cupom fiscal."
                        />
                    </div>
                    <Input 
                        label="CNPJ" 
                        value={cnpj} 
                        onChange={e => setCnpj(e.target.value)} 
                        placeholder="00.000.000/0000-00" 
                        disabled={isSaving}
                        icon={<IconID />}
                    />
                    <Input 
                        label="Pessoa de Contato" 
                        value={contactPerson} 
                        onChange={e => setContactPerson(e.target.value)} 
                        required 
                        disabled={isSaving} 
                        placeholder="Nome do representante"
                        icon={<IconUser />}
                    />
                    <div className="md:col-span-2" data-testid="campo-endereco">
                        <Input
                            label="Endereço da loja"
                            value={address}
                            onChange={e => setAddress(e.target.value)}
                            disabled={isSaving}
                            placeholder="Rua, número, bairro, cidade - UF"
                            hint="Usado no roteiro de compras (Google Maps / Waze). Vem sozinho ao importar o XML da nota."
                            icon={<IconMapPin />}
                        />
                        <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-semibold">
                            <button type="button" onClick={buscarEndereco} disabled={buscando || isSaving} className="text-primary-700 hover:underline disabled:opacity-50">
                                {buscando ? 'Buscando...' : 'Buscar pelo CNPJ'}
                            </button>
                            {address.trim() && <a href={linkGoogleMapsLugar(address)} target="_blank" rel="noreferrer" className="text-primary-700 hover:underline">Conferir no mapa</a>}
                        </div>
                    </div>
                </div>
            </div>

            <div className="bg-blue-50/30 p-4 rounded-lg border border-blue-100/50 space-y-4">
                <h4 className="text-xs font-bold text-primary-700 uppercase tracking-wider flex items-center gap-2">
                    <IconPhone /> Canais de Comunicação
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input 
                        label="Telefone / WhatsApp" 
                        type="tel" 
                        value={phone} 
                        onChange={e => setPhone(e.target.value)} 
                        required 
                        disabled={isSaving} 
                        placeholder="(00) 00000-0000"
                        icon={<IconPhone />}
                    />
                    <Input 
                        label="E-mail Corporativo" 
                        type="email" 
                        value={email} 
                        onChange={e => setEmail(e.target.value)} 
                        required 
                        disabled={isSaving} 
                        placeholder="contato@empresa.com.br"
                        icon={<IconMail />}
                    />
                </div>
            </div>

            <div className="flex justify-end items-center gap-3 pt-4 border-t border-gray-100">
                <button 
                    type="button" 
                    onClick={onCancel} 
                    className="px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors"
                    disabled={isSaving}
                >
                    Cancelar
                </button>
                <Button 
                    type="submit" 
                    disabled={isSaving}
                    className="flex items-center gap-2 min-w-[120px] justify-center"
                >
                    {isSaving ? (
                        <>
                            <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Salvando...
                        </>
                    ) : (
                        'Salvar Registro'
                    )}
                </Button>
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
            <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-red-50 rounded-lg border border-red-100">
                    <div className="bg-red-100 p-2 rounded-full">
                         <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                    </div>
                    <p className="text-sm text-red-800">
                        A exclusão do fornecedor <strong>{supplier.name}</strong> é permanente e pode afetar o histórico de entradas.
                    </p>
                </div>
                
                <div className="space-y-2">
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Confirme o nome para excluir:</label>
                    <Input
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        placeholder={supplier.name}
                        disabled={isDeleting}
                    />
                </div>

                {error && <p className="text-xs text-red-600 font-bold bg-red-50 p-2 rounded">{error}</p>}
                
                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-500" disabled={isDeleting}>Cancelar</button>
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
    const [completando, setCompletando] = useState(false);
    const [search, setSearch] = useState('');
    const q = useDebounced(normalize(search), 200);
    const [perPage, setPerPage] = usePerPage('suppliers', 25);

    // Ordem alfabética + busca por nome, CNPJ (com ou sem pontuação), contato, telefone ou e-mail
    const sortedSuppliers = useMemo(() => {
        const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
        return suppliers.filter((s) => s.isActive !== false).map((s) => ({
            s, text: normalize(`${s.name} ${s.cnpj || ''} ${(s.cnpj || '').replace(/\D/g, '')} ${s.contactPerson} ${s.phone} ${s.email} ${s.address || ''}`),
        })).sort((a, b) => collator.compare(a.s.name, b.s.name));
    }, [suppliers]);
    const semEnderecoNaLista = useMemo(() => sortedSuppliers.filter((x) => !String(x.s.address || '').trim()).length, [sortedSuppliers]);
    const filteredSuppliers = useMemo(() => sortedSuppliers.filter((x) => !q || q.split(/\s+/).every((w) => x.text.includes(w))).map((x) => x.s), [sortedSuppliers, q]);
    const pg = usePagination(filteredSuppliers, perPage, `${q}|${perPage}`);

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
        <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-2xl font-bold text-gray-800">Fornecedores</h1>
                <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" icon={<IconMapPin className="h-4 w-4" />} onClick={() => setCompletando(true)} data-testid="completar-enderecos">
                    Completar endereços{semEnderecoNaLista ? ` (${semEnderecoNaLista})` : ''}
                </Button>
                <Button onClick={openAddModal}>
                    <span className="flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
                        Novo Fornecedor
                    </span>
                </Button>
                </div>
            </div>
            <CompletarEnderecosModal aberto={completando} aoFechar={() => setCompletando(false)} />

            <Card className="p-3 sm:p-4 space-y-3">
                <Input placeholder="Buscar por nome, fantasia, CNPJ, contato ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />} aria-label="Buscar fornecedor" />
                <PageBar page={pg.page} totalPages={pg.totalPages} perPage={pg.perPage} total={pg.total} onPageChange={pg.setPage} label="fornecedores" />
                {!filteredSuppliers.length && <p className="py-6 text-center text-sm text-gray-500">Nenhum fornecedor encontrado.</p>}
            </Card>

            {/* Desktop Table View */}
            <div className="hidden lg:block">
                <Card className="overflow-hidden border-none shadow-sm ring-1 ring-gray-100">
                    <table className="min-w-full divide-y divide-gray-100 table-fixed">
                        <thead className="bg-gray-50/80">
                            <tr>
                                <th scope="col" className="w-1/4 px-4 py-3 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Identificação</th>
                                <th scope="col" className="w-1/4 px-4 py-3 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Contato</th>
                                <th scope="col" className="w-1/4 px-4 py-3 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest">Canais Digitais</th>
                                <th scope="col" className="w-1/4 px-4 py-3 text-right text-[10px] font-bold text-gray-400 uppercase tracking-widest">Gerenciamento</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-50">
                            {pg.pageItems.map(supplier => (
                                <tr key={supplier.id} className="hover:bg-blue-50/40 transition-colors group">
                                    <td className="px-4 py-4">
                                        <div className="text-sm font-bold text-gray-800 truncate" title={supplier.name}>{supplier.tradeName || supplier.name}</div>
                                        {supplier.tradeName && <div className="text-xs text-gray-500 truncate" title={supplier.name}>{supplier.name}</div>}
                                        <div className="text-[10px] text-gray-400 font-mono mt-0.5">{supplier.cnpj || 'CNPJ não informado'}</div>
                                        {supplier.address
                                            ? <div className="text-xs text-gray-500 mt-1 line-clamp-2" title={supplier.address}>📍 {supplier.address}</div>
                                            : <div className="text-[11px] text-amber-600 mt-1">sem endereço (edite ou importe uma nota)</div>}
                                    </td>
                                    <td className="px-4 py-4">
                                        <div className="text-sm text-gray-600 font-medium">{supplier.contactPerson}</div>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                                            <div className="text-xs text-primary-600 font-bold">{supplier.phone}</div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 overflow-hidden">
                                        <div className="text-xs text-gray-500 truncate hover:text-primary-700 transition-colors flex items-center gap-2" title={supplier.email}>
                                            <IconMail />
                                            {supplier.email}
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-right space-x-1">
                                        <button 
                                            onClick={() => openEditModal(supplier)}
                                            className="p-2 text-gray-400 hover:text-primary-600 hover:bg-blue-50 rounded-lg transition-all"
                                            title="Editar" aria-label="Editar">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                                        </button>
                                        <button 
                                            onClick={() => setDeletingSupplier(supplier)}
                                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                            title="Excluir" aria-label="Excluir">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            </div>

            {/* Mobile/Tablet View */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
                {pg.pageItems.map(supplier => (
                    <Card key={supplier.id} className="p-4 relative">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <h3 className="font-bold text-gray-900 break-words">{supplier.tradeName || supplier.name}</h3>
                                {supplier.tradeName && <p className="text-xs text-gray-500 break-words">{supplier.name}</p>}
                                <p className="text-[10px] text-gray-400 font-mono">{supplier.cnpj || 'Sem CNPJ'}</p>
                                {supplier.address ? <p className="mt-1 text-xs text-gray-500 break-words">📍 {supplier.address}</p> : <p className="mt-1 text-[11px] text-amber-600">sem endereço</p>}
                            </div>
                            <div className="flex gap-1">
                                <button onClick={() => openEditModal(supplier)} className="p-2 bg-gray-50 rounded-lg text-primary-600" aria-label="Editar" title="Editar"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg></button>
                                <button onClick={() => setDeletingSupplier(supplier)} className="p-2 bg-gray-50 rounded-lg text-red-600" aria-label="Excluir" title="Excluir"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>
                            </div>
                        </div>
                        <div className="space-y-2 border-t pt-3">
                            <div className="flex items-center gap-2 text-xs text-gray-600">
                                <IconUser /> {supplier.contactPerson}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-primary-700 font-bold">
                                <IconPhone /> {supplier.phone}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-500 italic">
                                <IconMail /> {supplier.email}
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            <Pagination currentPage={pg.page} totalPages={pg.totalPages} onPageChange={pg.setPage} itemsPerPage={pg.perPage} totalItems={pg.total} onPerPageChange={setPerPage} perPageOptions={[25, 50, 100]} />

            <Modal 
                isOpen={isModalOpen} 
                onClose={() => setIsModalOpen(false)} 
                title={editingSupplier ? 'Atualizar Fornecedor' : 'Cadastrar Novo Fornecedor'}
            >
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
