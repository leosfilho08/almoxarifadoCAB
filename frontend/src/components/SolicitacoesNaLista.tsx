import React, { useEffect, useState } from 'react';
import { Card, CardHeader } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { listPurchaseRequests } from '../lib/api';
import { dateBR } from '../lib/format';

/**
 * Solicitações de compra aprovadas (e pendentes) aparecendo na lista de compras:
 * as de produto já cadastrado entram na lista com um clique; as de item novo ficam à vista para cotar.
 */
export const SolicitacoesNaLista: React.FC<{ linhas: any[]; marcados: Set<string>; onIncluir: (productId: string, quantidade: number) => void }> = ({ linhas, marcados, onIncluir }) => {
    const [itens, setItens] = useState<any[]>([]);
    useEffect(() => { listPurchaseRequests('Aprovada,Pendente').then(setItens).catch(() => setItens([])); }, []);
    if (!itens.length) return null;
    const existe = (id?: string) => !!id && linhas.some((l) => l.productId === id);

    return (
        <Card data-testid="solicitacoes-na-lista">
            <CardHeader title={`Solicitações de compra (${itens.length})`} subtitle="Pedidos feitos pelos setores. Os de produto cadastrado entram na lista com um clique." />
            <ul className="divide-y divide-gray-100">
                {itens.map((r) => {
                    const pid = r.productId?.id;
                    const jaMarcado = !!pid && marcados.has(pid);
                    return (
                        <li key={r.id} className="flex flex-col gap-2 px-5 py-3 text-sm sm:flex-row sm:items-center">
                            <div className="min-w-0 flex-1">
                                <p className="font-semibold text-gray-900 break-words">
                                    {r.name} <span className="font-normal text-gray-500">· {r.quantity} {r.unit}</span>{' '}
                                    {r.urgency === 'Urgente' && <Badge variant="danger">Urgente</Badge>}{' '}
                                    {r.status === 'Pendente' && <Badge variant="warning">aguardando aprovação</Badge>}
                                    {!pid && <Badge variant="info">item novo — cotar</Badge>}
                                </p>
                                <p className="text-xs text-gray-500">{r.number} · {r.requestedBy?.name}{r.sectorId?.name ? ` · ${r.sectorId.name}` : ''} · {dateBR(r.createdAt)}{r.justification ? ` · ${r.justification}` : ''}</p>
                            </div>
                            {pid && existe(pid) && (
                                <Button size="sm" variant={jaMarcado ? 'outline' : 'primary'} disabled={jaMarcado} onClick={() => onIncluir(pid, Number(r.quantity))}>
                                    {jaMarcado ? 'Na lista' : 'Incluir na lista'}
                                </Button>
                            )}
                        </li>
                    );
                })}
            </ul>
            <p className="border-t border-gray-100 px-5 py-2 text-xs text-gray-500">Aprove, recuse ou dê baixa em <b>Almoxarifado › Solicitações de compra</b>.</p>
        </Card>
    );
};
