import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { PageHeader, EmptyState, useDebounced } from '../ui/Common';
import { IconSearch, IconPlus, IconEdit, IconTrash } from '../ui/Icons';
import { useConfirm } from '../ui/ConfirmProvider';
import { normalize, plural } from '../../lib/format';

type Item = { id: string; name: string; [key: string]: any };
export type CatalogField = { key: string; label: string; type?: 'text' | 'email' | 'tel' | 'textarea'; placeholder?: string; required?: boolean };

interface Props {
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    /** "setor", "local", "responsável" — usado nos textos */
    noun: string;
    newLabel: string;
    items: Item[];
    fields: CatalogField[];
    /** Linha de apoio exibida abaixo do nome */
    secondary?: (item: Item) => string | undefined;
    /** Quantos bens usam este cadastro */
    countOf?: (item: Item) => number;
    onAdd: (data: Record<string, string>) => Promise<void>;
    onUpdate: (data: Item) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
}

/**
 * Tela de cadastro simples do patrimônio (setores, locais, responsáveis):
 * busca, lista com ações sempre visíveis (funciona no toque e no teclado) e formulário em modal.
 */
export const CatalogPage: React.FC<Props> = ({ title, subtitle, icon, noun, newLabel, items, fields, secondary, countOf, onAdd, onUpdate, onDelete }) => {
    const confirm = useConfirm();
    const [search, setSearch] = useState('');
    const q = useDebounced(normalize(search), 150);
    const [editing, setEditing] = useState<Item | null>(null);
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);

    const list = useMemo(() => [...items]
        .filter((i) => !q || normalize(`${i.name} ${secondary?.(i) || ''}`).includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })), [items, q, secondary]);

    const openForm = (item?: Item) => {
        setEditing(item || null);
        setForm(Object.fromEntries([['name', item?.name || ''], ...fields.filter((f) => f.key !== 'name').map((f) => [f.key, item?.[f.key] || ''])]));
        setOpen(true);
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const data = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
            if (editing) await onUpdate({ ...editing, ...data });
            else await onAdd(data);
            toast.success(editing ? 'Alterações salvas.' : `${noun.charAt(0).toUpperCase()}${noun.slice(1)} cadastrado.`);
            setOpen(false);
        } catch { /* a camada de dados já mostra o erro */ } finally {
            setSaving(false);
        }
    };

    const remove = async (item: Item) => {
        const n = countOf?.(item) || 0;
        const ok = await confirm({
            title: `Excluir ${noun}?`, danger: true, confirmText: 'Excluir',
            message: <>
                <p><b>{item.name}</b> será removido da lista.</p>
                {n > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">Há {plural(n, 'bem vinculado', 'bens vinculados')} a este {noun}. Confira antes de excluir.</p>}
            </>,
        });
        if (!ok) return;
        try { await onDelete(item.id); toast.success('Excluído.'); } catch { /* erro já exibido */ }
    };

    const iconBtn = 'inline-flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 transition-colors';

    return (
        <div>
            <PageHeader title={title} subtitle={subtitle} icon={icon}
                actions={<Button icon={<IconPlus className="h-4 w-4" />} onClick={() => openForm()}>{newLabel}</Button>} />

            <Card className="mb-5 p-3 sm:p-4">
                <Input placeholder={`Buscar ${noun} pelo nome...`} aria-label={`Buscar ${noun}`} value={search} onChange={(e) => setSearch(e.target.value)} icon={<IconSearch />}
                    hint={plural(list.length, 'cadastro', 'cadastros') + (q ? ` encontrados de ${items.length}` : '')} />
            </Card>

            <Card>
                {list.length === 0 ? (
                    items.length
                        ? <EmptyState title="Nada encontrado" description="Confira a grafia da busca." />
                        : <EmptyState title={`Nenhum ${noun} cadastrado`} description="Cadastre aqui ou importe a planilha patrimonial em Backup e configurações." icon={icon}
                            action={<Button icon={<IconPlus className="h-4 w-4" />} onClick={() => openForm()}>{newLabel}</Button>} />
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {list.map((item) => {
                            const n = countOf?.(item);
                            const extra = secondary?.(item);
                            return (
                                <li key={item.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-900 break-words">{item.name}</p>
                                        {extra && <p className="text-sm text-gray-600 break-words">{extra}</p>}
                                    </div>
                                    {n !== undefined && <span className="chip shrink-0 bg-gray-100 text-gray-700 normal-case tracking-normal">{plural(n, 'bem', 'bens')}</span>}
                                    <div className="flex shrink-0">
                                        <button onClick={() => openForm(item)} className={`${iconBtn} hover:bg-gray-100 hover:text-primary-700`} title="Editar" aria-label={`Editar ${item.name}`}><IconEdit className="h-4 w-4" /></button>
                                        <button onClick={() => remove(item)} className={`${iconBtn} hover:bg-red-50 hover:text-red-600`} title="Excluir" aria-label={`Excluir ${item.name}`}><IconTrash className="h-4 w-4" /></button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Card>

            <Modal isOpen={open} onClose={() => setOpen(false)} title={editing ? `Editar ${noun}` : newLabel}>
                <form onSubmit={save} className="space-y-4">
                    {fields.map((f) => f.type === 'textarea'
                        ? <Textarea key={f.key} id={`cat-${f.key}`} label={f.label} placeholder={f.placeholder} value={form[f.key] || ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                        : <Input key={f.key} id={`cat-${f.key}`} label={f.label} type={f.type || 'text'} placeholder={f.placeholder} required={f.required} autoFocus={f.key === 'name'}
                            value={form[f.key] || ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />)}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
                        <Button type="submit" loading={saving}>Salvar</Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};
