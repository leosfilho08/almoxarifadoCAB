/** Notas começadas e ainda não salvas. */

import React from 'react';
import { haQuanto } from '../../lib/entryDraft';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

export const DraftsCard: React.FC<{
    drafts: any[];
    onContinuar: (id: string) => void;
    onExcluir: (d: any) => void;
}> = ({ drafts, onContinuar, onExcluir }) => (
    <Card className="border-l-4 border-l-amber-400" data-testid="rascunhos">
        <div className="border-b border-gray-100 px-4 py-3 sm:px-5">
            <p className="font-bold text-gray-900">Rascunhos ({drafts.length})</p>
            <p className="text-xs text-gray-500">Notas começadas e ainda não salvas. Continue de onde parou.</p>
        </div>
        <ul className="divide-y divide-gray-100">
            {drafts.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 break-words">
                            {d.compraRapida ? '⚡ Compra rápida' : d.invoiceNumber ? `NF ${d.invoiceNumber}` : 'Nota sem número'} · {d.supplierId?.tradeName || d.supplierId?.name || (d.compraRapida ? 'sem fornecedor' : 'fornecedor não escolhido')}
                        </p>
                        <p className="text-xs text-gray-500">
                            {d.items.length} item(ns){d.documentTotal != null ? ` · documento ${Number(d.documentTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}
                            {' · '}editado {haQuanto(d.updatedAt)}{d.updatedBy?.name ? ` por ${d.updatedBy.name}` : ''}
                        </p>
                    </div>
                    <Button onClick={() => onContinuar(d.id)}>Continuar</Button>
                    <Button variant="outline" onClick={() => onExcluir(d)} aria-label={`Excluir rascunho ${d.invoiceNumber || ''}`}>Excluir</Button>
                </li>
            ))}
        </ul>
    </Card>
);
