import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

export type ConfirmOptions = {
    title: string;
    message?: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    /** Ação destrutiva (botão vermelho) */
    danger?: boolean;
};
type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

// Sem provedor (ex.: telas públicas), cai no confirm do navegador
const ConfirmContext = createContext<ConfirmFn>((o) => Promise.resolve(window.confirm(o.title)));

/**
 * Confirmação no padrão visual do sistema, no lugar do window.confirm():
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: 'Excluir?', danger: true }))) return;
 */
export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const resolver = useRef<((v: boolean) => void) | undefined>(undefined);

    const confirm = useCallback<ConfirmFn>((o) => new Promise<boolean>((resolve) => {
        resolver.current?.(false); // uma confirmação por vez
        resolver.current = resolve;
        setOptions(o);
    }), []);

    const close = (value: boolean) => {
        resolver.current?.(value);
        resolver.current = undefined;
        setOptions(null);
    };

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <Modal isOpen={!!options} onClose={() => close(false)} size="sm" title={options?.title || ''}
                footer={
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="secondary" onClick={() => close(false)}>{options?.cancelText || 'Cancelar'}</Button>
                        <Button variant={options?.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>{options?.confirmText || 'Confirmar'}</Button>
                    </div>
                }>
                {options?.message && <div className="text-sm text-gray-700 space-y-2">{options.message}</div>}
            </Modal>
        </ConfirmContext.Provider>
    );
};

export const useConfirm = () => useContext(ConfirmContext);
