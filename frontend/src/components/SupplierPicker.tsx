import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { lookupCnpj } from '../lib/api';
import { SearchSelect } from './ui/SearchSelect';
import { Modal } from './ui/Modal';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { IconPlus } from './ui/Icons';
import { dateBR } from '../lib/format';

const fmtCnpj = (v?: string) => {
    const d = (v || '').replace(/\D/g, '');
    return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : v || '';
};

interface Props {
    value: string;
    onChange: (id: string) => void;
    label?: string;
    required?: boolean;
    disabled?: boolean;
    /** Mostra a opção "Todos os fornecedores" (para filtros) */
    allowAll?: boolean;
    /** Fornecedor opcional: mostra "Sem fornecedor" e permite limpar a escolha */
    optional?: boolean;
    /** Permite cadastrar um fornecedor novo sem sair da tela */
    allowCreate?: boolean;
    /** CNPJ vindo do cupom fiscal: abre o cadastro já preenchido (consulta a Receita) */
    createForCnpj?: string;
    onCreateHandled?: () => void;
}

/**
 * Seletor de fornecedores: ordem alfabética, busca por nome, CNPJ, contato, telefone ou e-mail,
 * usados recentemente no topo, número de notas e data da última compra.
 */
export const SupplierPicker: React.FC<Props> = ({ value, onChange, label = 'Fornecedor', required, disabled, allowAll, optional, allowCreate, createForCnpj, onCreateHandled }) => {
    const { suppliers, productEntries, addSupplier } = useData();
    const [creating, setCreating] = useState<null | { name: string; tradeName: string; cnpj: string; contactPerson: string; phone: string; email: string; address?: string }>(null);
    const [saving, setSaving] = useState(false);
    const [lookupInfo, setLookupInfo] = useState<string>('');
    const [looking, setLooking] = useState(false);

    // Abre o cadastro já preenchido quando o cupom traz um CNPJ ainda não cadastrado
    React.useEffect(() => {
        if (!createForCnpj) return;
        let alive = true;
        setLooking(true);
        setLookupInfo('Consultando o CNPJ na Receita Federal...');
        setCreating({ name: '', tradeName: '', cnpj: fmtCnpj(createForCnpj), contactPerson: '', phone: '', email: '' });
        lookupCnpj(createForCnpj)
            .then((r) => {
                if (!alive) return;
                if (r.existing) {                       // já cadastrado: apenas seleciona
                    onChange(r.existing.id);
                    setCreating(null);
                    toast.success(`Fornecedor já cadastrado: ${r.existing.tradeName || r.existing.name}`);
                    return;
                }
                if (r.found) {
                    setCreating((prev) => ({
                        ...(prev as any),
                        name: r.name || '',
                        tradeName: r.tradeName || '',
                        phone: r.phone || '',
                        email: r.email || '',
                        address: r.address || '',
                        contactPerson: (prev as any)?.contactPerson || '',
                    }));
                    setLookupInfo([r.activity, r.address, r.status && `Situação: ${r.status}`].filter(Boolean).join(' · '));
                } else {
                    setLookupInfo(r.message || 'Não foi possível consultar o CNPJ — preencha os dados manualmente.');
                }
            })
            .catch((e) => alive && setLookupInfo(e.message || 'Consulta indisponível — preencha manualmente.'))
            .finally(() => { if (alive) { setLooking(false); onCreateHandled?.(); } });
        return () => { alive = false; };
    }, [createForCnpj]); // eslint-disable-line react-hooks/exhaustive-deps

    const stats = useMemo(() => {
        const m = new Map<string, { count: number; last: number }>();
        for (const e of productEntries) {
            const id = e.supplierId?.id;
            if (!id) continue;
            const cur = m.get(id) || { count: 0, last: 0 };
            cur.count++;
            cur.last = Math.max(cur.last, new Date(e.issueDate).getTime());
            m.set(id, cur);
        }
        return m;
    }, [productEntries]);

    const options = useMemo(() => suppliers.filter((s) => s.isActive !== false).map((s) => {
        const st = stats.get(s.id);
        const cnpj = fmtCnpj(s.cnpj);
        return {
            value: s.id,
            label: s.tradeName || s.name,
            description: [s.tradeName ? s.name : '', cnpj && `CNPJ ${cnpj}`, s.contactPerson].filter(Boolean).join(' · '),
            meta: st ? `${st.count} NF · ${dateBR(new Date(st.last))}` : 'sem notas',
            keywords: `${s.tradeName || ''} ${s.name} ${s.cnpj || ''} ${(s.cnpj || '').replace(/\D/g, '')} ${s.email || ''} ${s.phone || ''}`,
        };
    }), [suppliers, stats]);

    const recent = useMemo(() => [...stats.entries()].sort((a, b) => b[1].last - a[1].last).slice(0, 5).map(([id]) => id), [stats]);

    const save = async () => {
        if (!creating) return;
        const { name, contactPerson, phone, email } = creating;
        if (!name.trim() || !contactPerson.trim() || !phone.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
            toast.error('Preencha nome, contato, telefone e um e-mail válido.');
            return;
        }
        const dup = suppliers.find((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase()
            || (creating.cnpj && s.cnpj && s.cnpj.replace(/\D/g, '') === creating.cnpj.replace(/\D/g, '')));
        if (dup) { toast.error(`Já existe um fornecedor com esse nome/CNPJ: ${dup.name}`); onChange(dup.id); setCreating(null); return; }
        setSaving(true);
        try {
            const created = await addSupplier({ ...creating, name: name.trim().toUpperCase(), email: email.trim() } as any);
            if (created?.id) onChange(created.id);
            toast.success('Fornecedor cadastrado e selecionado.');
            setCreating(null);
        } catch { /* toast já exibido */ } finally { setSaving(false); }
    };

    return (
        <>
            <SearchSelect
                label={label} required={required} disabled={disabled}
                value={value} onChange={onChange} options={options} recent={recent}
                placeholder={allowAll ? 'Todos os fornecedores' : optional ? 'Sem fornecedor' : 'Selecione um fornecedor'}
                searchPlaceholder="Buscar por nome, CNPJ, contato ou e-mail..."
                clearLabel={allowAll ? 'Todos os fornecedores' : optional ? 'Sem fornecedor' : undefined}
                emptyText="Nenhum fornecedor encontrado."
                footer={allowCreate ? (close, term) => (
                    <button type="button" onClick={() => { close(); setCreating({ name: term.toUpperCase(), tradeName: '', cnpj: /^\d[\d./-]+$/.test(term) ? term : '', contactPerson: '', phone: '', email: '' }); }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50">
                        <IconPlus className="h-4 w-4" /> Cadastrar novo fornecedor{term ? ` “${term}”` : ''}
                    </button>
                ) : undefined}
            />
            <Modal isOpen={!!creating} onClose={() => { setCreating(null); setLookupInfo(''); }} size="md" title="Novo fornecedor" subtitle="Cadastro rápido — pode ser completado depois em Fornecedores"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => { setCreating(null); setLookupInfo(''); }} disabled={saving}>Cancelar</Button><Button onClick={save} loading={saving}>Cadastrar e selecionar</Button></div>}>
                {creating && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {(looking || lookupInfo) && (
                            <p className={`sm:col-span-2 rounded-lg border px-3 py-2 text-xs ${looking ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-gray-200 bg-gray-50 text-gray-600'}`}>
                                {looking ? 'Consultando o CNPJ na Receita Federal...' : lookupInfo}
                            </p>
                        )}
                        <Input label="Razão social / nome *" containerClassName="sm:col-span-2" value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} autoFocus />
                        <Input label="Nome fantasia" containerClassName="sm:col-span-2" value={creating.tradeName} onChange={(e) => setCreating({ ...creating, tradeName: e.target.value })} placeholder="Como a empresa é conhecida" />
                        <Input label="CNPJ" value={creating.cnpj} onChange={(e) => setCreating({ ...creating, cnpj: e.target.value })} placeholder="00.000.000/0000-00" />
                        <Input label="Pessoa de contato *" value={creating.contactPerson} onChange={(e) => setCreating({ ...creating, contactPerson: e.target.value })} />
                        <Input label="Telefone *" value={creating.phone} onChange={(e) => setCreating({ ...creating, phone: e.target.value })} placeholder="(81) 99999-9999" />
                        <Input label="E-mail *" type="email" value={creating.email} onChange={(e) => setCreating({ ...creating, email: e.target.value })} />
                        <Input label="Endereço da loja" containerClassName="sm:col-span-2" value={creating.address || ''} onChange={(e) => setCreating({ ...creating, address: e.target.value })} placeholder="Rua, número, bairro, cidade - UF (para o roteiro de compras)" />
                    </div>
                )}
            </Modal>
        </>
    );
};
