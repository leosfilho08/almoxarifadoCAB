import React, { useState } from 'react';
import { cn } from './ui/cn';

/**
 * Descrição curta + "também chamado de" + detalhes do material, recolhidos até a pessoa tocar em "Ver detalhes".
 * É o que o solicitante lê para ter certeza de que está pedindo o item certo.
 */
export const ProductInfo: React.FC<{ name: string; description?: string; details?: string; aliases?: string[]; achouPor?: string | null; dark?: boolean; className?: string }> = ({ name, description, details, aliases, achouPor, dark, className }) => {
    const [aberto, setAberto] = useState(false);
    const curta = description && description.trim() && description.trim() !== name.trim() ? description : '';
    const temMais = !!(details || (aliases && aliases.length));
    const mudo = dark ? 'text-[#94a3b8]' : 'text-gray-500';
    return (
        <div className={className}>
            {curta && <p className={cn('mt-0.5 text-xs', mudo, aberto ? '' : 'line-clamp-2')}>{curta}</p>}
            {achouPor && !aberto && <p className={cn('mt-0.5 text-[11px] font-semibold', dark ? 'text-blue-300' : 'text-primary-700')}>Também chamado de “{achouPor}”</p>}
            {temMais && (
                <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} data-testid="ver-detalhes"
                    className={cn('mt-1 text-[11px] font-bold hover:underline', dark ? 'text-blue-300' : 'text-primary-700')}>
                    {aberto ? 'Ocultar detalhes ▴' : 'Ver detalhes ▾'}
                </button>
            )}
            {aberto && (
                <div className={cn('mt-1.5 space-y-1.5 rounded-lg border p-2.5 text-xs', dark ? 'border-white/10 bg-white/5 text-[#cbd5e1]' : 'border-gray-200 bg-gray-50 text-gray-700')} data-testid="detalhes-produto">
                    {details && <p className="whitespace-pre-line leading-relaxed">{details}</p>}
                    {aliases && aliases.length > 0 && (
                        <p><span className={cn('font-semibold', dark ? 'text-white' : 'text-gray-900')}>Também chamado de:</span> {aliases.join(' · ')}</p>
                    )}
                </div>
            )}
        </div>
    );
};
