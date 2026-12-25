import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { IconAlert } from './Icons';

interface ConfirmOptions {
    /** Título curto da pergunta (padrão: "Confirmar ação") */
    title?: string;
    /** Corpo da mensagem. Quebras de linha (\n) viram parágrafos. */
    message: React.ReactNode;
    /** Texto do botão que confirma (padrão: "Confirmar") */
    confirmLabel?: string;
    cancelLabel?: string;
    /** Nomes alternativos dos rótulos dos botões */
    confirmText?: string;
    cancelText?: string;
    /** Deixa o botão de confirmar vermelho, para ações destrutivas (padrão: true) */
    danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * Substitui window.confirm por um modal no padrão visual do sistema.
 * Uso: const confirm = useConfirm(); if (await confirm('Excluir este item?')) { ... }
 * Também aceita um objeto com título, mensagem em várias linhas e rótulos dos botões.
 */
export const useConfirm = (): ConfirmFn => {
    const fn = useContext(ConfirmContext);
    if (!fn) throw new Error('useConfirm precisa estar dentro de <ConfirmProvider>');
    return fn;
};

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [opts, setOpts] = useState<ConfirmOptions | null>(null);
    const resolver = useRef<((v: boolean) => void) | undefined>(undefined);

    const confirm = useCallback<ConfirmFn>((options) => {
        setOpts(typeof options === 'string' ? { message: options } : options);
        return new Promise<boolean>((resolve) => { resolver.current = resolve; });
    }, []);

    const responder = (valor: boolean) => { resolver.current?.(valor); setOpts(null); };

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <Modal isOpen={!!opts} onClose={() => responder(false)} size="sm" title={opts?.title || 'Confirmar ação'}
                footer={<div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => responder(false)}>{opts?.cancelLabel || opts?.cancelText || 'Cancelar'}</Button>
                    <Button variant={opts?.danger === false ? 'primary' : 'danger'} onClick={() => responder(true)} autoFocus>{opts?.confirmLabel || opts?.confirmText || 'Confirmar'}</Button>
                </div>}>
                <div className="flex gap-3">
                    <IconAlert className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
                    <div className="space-y-2 text-sm text-gray-700">
                        {typeof opts?.message === 'string'
                            ? opts.message.split('\n').filter(Boolean).map((linha, i) => <p key={i}>{linha}</p>)
                            : opts?.message}
                    </div>
                </div>
            </Modal>
        </ConfirmContext.Provider>
    );
};
