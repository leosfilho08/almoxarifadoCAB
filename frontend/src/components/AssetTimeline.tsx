import React from 'react';
import { dateTimeBR } from '../lib/format';

const ESTILO: Record<string, { rotulo: string; cor: string }> = {
    cadastro: { rotulo: 'Cadastro', cor: '#059669' },
    localizacao: { rotulo: 'Mudou de lugar', cor: '#0284c7' },
    movimentacao: { rotulo: 'Movimentação', cor: '#0284c7' },
    responsavel: { rotulo: 'Responsável', cor: '#7c3aed' },
    situacao: { rotulo: 'Situação', cor: '#d97706' },
    edicao: { rotulo: 'Edição', cor: '#6b7280' },
    manutencao: { rotulo: 'Manutenção', cor: '#ea580c' },
    inventario: { rotulo: 'Conferência', cor: '#0891b2' },
    foto: { rotulo: 'Foto', cor: '#db2777' },
    baixa: { rotulo: 'Baixa', cor: '#dc2626' },
};

/** Linha do tempo do bem (do mais recente ao mais antigo). `publico` esconde quem fez. */
export const AssetTimeline: React.FC<{ eventos: { type: string; description: string; byName?: string; createdAt?: string; at?: string }[]; publico?: boolean }> = ({ eventos, publico }) => (
    <ol className="relative space-y-3 border-l-2 border-gray-200 pl-4" data-testid="linha-do-tempo">
        {eventos.map((e, i) => {
            const est = ESTILO[e.type] || ESTILO.edicao;
            return (
                <li key={i} className="relative">
                    <span className="absolute -left-[22px] top-1.5 h-3 w-3 rounded-full border-2 border-white" style={{ background: est.cor }} />
                    <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: est.cor }}>{est.rotulo}</p>
                    <p className="text-sm text-gray-800 break-words">{e.description}</p>
                    <p className="text-xs text-gray-500">{dateTimeBR(e.createdAt || e.at)}{!publico && e.byName ? ` · ${e.byName}` : ''}</p>
                </li>
            );
        })}
    </ol>
);
