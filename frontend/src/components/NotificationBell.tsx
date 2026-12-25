import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { getNotifications, AppNotification } from '../lib/api';
import { IconBell, IconCheck } from './ui/Icons';
import { cn } from './ui/cn';

const LIDAS_KEY = 'gap-notificacoes-lidas';
const INTERVALO_MS = 60 * 1000; // confere a cada minuto — não precisa ser em tempo real

/** IDs já lidos, guardados no navegador (não há "marcar como lido" no servidor). */
const carregarLidas = (): Set<string> => {
    try { return new Set(JSON.parse(localStorage.getItem(LIDAS_KEY) || '[]')); } catch { return new Set(); }
};
const salvarLidas = (ids: Set<string>) => {
    // mantém só as 200 mais recentes para o localStorage não crescer para sempre
    localStorage.setItem(LIDAS_KEY, JSON.stringify([...ids].slice(-200)));
};

const tempoRelativo = (iso: string) => {
    const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h}h`;
    return `há ${Math.floor(h / 24)}d`;
};

/** Balão de alerta (nova solicitação de compra, material que chegou…): fica 15 s, tem "Abrir" e "Fechar". */
export const AlertaToast: React.FC<{ visivel: boolean; titulo: string; mensagem: string; extra?: number; onAbrir: () => void; onFechar: () => void }> = ({ visivel, titulo, mensagem, extra = 0, onAbrir, onFechar }) => (
    <div role="alert" data-testid="alerta-toast"
        className={cn('pointer-events-auto flex w-[min(92vw,380px)] gap-3 rounded-xl border border-primary-200 bg-white p-3 shadow-xl transition-all', visivel ? 'animate-scale-in opacity-100' : 'opacity-0')}>
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700"><IconBell className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-gray-900 break-words">{titulo}</p>
            <p className="text-xs text-gray-600 break-words">{mensagem}</p>
            {extra > 0 && <p className="mt-0.5 text-xs font-semibold text-gray-500">e mais {extra} {extra === 1 ? 'aviso' : 'avisos'} no sino</p>}
            <div className="mt-2 flex gap-2">
                <button type="button" onClick={onAbrir} className="rounded-lg bg-primary-600 px-3 py-1 text-xs font-semibold text-white hover:bg-primary-700" data-testid="alerta-abrir">Abrir</button>
                <button type="button" onClick={onFechar} className="rounded-lg border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50">Fechar</button>
            </div>
        </div>
    </div>
);

const corPonto: Record<AppNotification['tipo'], string> = { sucesso: 'bg-emerald-500', aviso: 'bg-amber-500', erro: 'bg-rose-500' };

/** Sino de notificações: pedidos decididos, reservas paradas, pendências e backup atrasado. */
export const NotificationBell: React.FC<{ onNavigate: (view: string) => void; aberto: boolean; onAberto: (v: boolean) => void; onNaoLidas: (n: number) => void }> = ({ onNavigate, aberto, onAberto, onNaoLidas }) => {
    const [itens, setItens] = useState<AppNotification[]>([]);
    const [lidas, setLidas] = useState<Set<string>>(carregarLidas);
    const ref = useRef<HTMLDivElement>(null);

    const vistas = useRef<Set<string> | null>(null); // ids já mostrados; null = ainda não carregou a primeira vez
    const navegar = useRef(onNavigate); navegar.current = onNavigate;
    useEffect(() => {
        /** Um balão por vez (vários alertas de uma vez viram um só, com "e mais N"). Abrir marca como lido e vai para a tela. */
        const avisar = (novos: AppNotification[]) => {
            if (!novos.length) return;
            const [primeiro, ...resto] = novos;
            const unico = novos.length === 1;
            toast.custom((t) => (
                <AlertaToast visivel={t.visible} titulo={unico ? primeiro.titulo : `${novos.length} avisos novos`} extra={0}
                    mensagem={unico ? primeiro.mensagem : `${primeiro.titulo} — ${primeiro.mensagem}${resto.length ? ` (e mais ${resto.length})` : ''}`}
                    onFechar={() => toast.dismiss(t.id)}
                    onAbrir={() => {
                        const lidasAgora = carregarLidas(); novos.forEach((n) => lidasAgora.add(n.id)); salvarLidas(lidasAgora); setLidas(new Set(lidasAgora));
                        toast.dismiss(t.id);
                        const destino = primeiro.link; if (destino) navegar.current(destino);
                    }} />
            ), { duration: 15000, id: `alerta-${primeiro.id}` });
        };
        const buscar = () => getNotifications().then((lista) => {
            setItens(lista);
            const pendentes = lista.filter((n) => n.alerta && !carregarLidas().has(n.id));
            if (vistas.current) {
                // alerta que CHEGOU desde a última conferência
                avisar(pendentes.filter((n) => !vistas.current!.has(n.id)));
            } else if (pendentes.length && !sessionStorage.getItem('gap-aviso-inicial')) {
                // ao entrar: se há pedido esperando você, mostra uma vez por sessão
                try { sessionStorage.setItem('gap-aviso-inicial', '1'); } catch { /* sem sessionStorage: só não evita repetir */ }
                avisar(pendentes);
            }
            vistas.current = new Set(lista.map((n) => n.id));
        }).catch(() => {});
        buscar();
        const id = window.setInterval(buscar, INTERVALO_MS);
        return () => window.clearInterval(id);
    }, []);

    // No computador o painel abre sob o sino; no celular, sobe acima da barra inferior
    const celular = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1023px)').matches;
    useEffect(() => {
        if (!aberto || celular) return;
        const aoClicarFora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onAberto(false); };
        document.addEventListener('mousedown', aoClicarFora);
        return () => document.removeEventListener('mousedown', aoClicarFora);
    }, [aberto, celular, onAberto]);

    const naoLidas = itens.filter((n) => !lidas.has(n.id));

    // Número de avisos na aba do navegador: quem deixa o sistema aberto vê "(2) GAP" e percebe o pedido novo
    useEffect(() => {
        const base = document.title.replace(/^\(\d+\)\s*/, '');
        document.title = naoLidas.length ? `(${naoLidas.length}) ${base}` : base;
    }, [naoLidas.length]);
    useEffect(() => { onNaoLidas(naoLidas.length); }, [naoLidas.length, onNaoLidas]);

    const marcarTodasLidas = () => {
        const novas = new Set(lidas); itens.forEach((n) => novas.add(n.id));
        setLidas(novas); salvarLidas(novas);
    };

    const clicarItem = (n: AppNotification) => {
        if (!lidas.has(n.id)) { const novas = new Set(lidas).add(n.id); setLidas(novas); salvarLidas(novas); }
        onAberto(false);
        if (n.link) onNavigate(n.link);
    };

    const painel = () => (
                <div className={cn(celular ? 'fixed inset-x-2 bottom-16 z-[51]' : 'absolute right-0 top-full mt-2 w-80 max-w-[90vw]', 'rounded-xl border border-gray-200 bg-white shadow-xl animate-slide-up')}>
                    <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
                        <p className="text-sm font-bold text-gray-900">Notificações</p>
                        {naoLidas.length > 0 && (
                            <button onClick={marcarTodasLidas} className="flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline">
                                <IconCheck className="h-3.5 w-3.5" /> Marcar todas como lidas
                            </button>
                        )}
                    </div>
                    <div className="max-h-[60vh] lg:max-h-96 overflow-y-auto">
                        {!itens.length ? (
                            <p className="px-4 py-8 text-center text-sm text-gray-400">Nada por aqui.</p>
                        ) : itens.map((n) => (
                            <button key={n.id} onClick={() => clicarItem(n)}
                                className={cn('flex w-full items-start gap-2.5 border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50', !lidas.has(n.id) && 'bg-sky-50/60')}>
                                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', corPonto[n.tipo])} />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-gray-900">{n.titulo}</span>
                                    <span className="block text-xs text-gray-600 break-words">{n.mensagem}</span>
                                    <span className="mt-0.5 block text-[11px] text-gray-400">{tempoRelativo(n.quando)}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
    );

    return (
        <div className="relative" ref={ref}>
            <button onClick={() => onAberto(!aberto)} aria-label={`Notificações${naoLidas.length ? ` (${naoLidas.length} não lida${naoLidas.length > 1 ? 's' : ''})` : ''}`}
                className="relative hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                <IconBell className="h-5 w-5" />
                {naoLidas.length > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                        {naoLidas.length > 9 ? '9+' : naoLidas.length}
                    </span>
                )}
            </button>
            {aberto && (celular ? createPortal(<>
                {/* tocar fora fecha */}
                <div className="fixed inset-x-0 bottom-14 top-0 z-[50] bg-black/30" onClick={() => onAberto(false)} aria-hidden="true" />
                {painel()}
            </>, document.body) : painel())}
        </div>
    );
};
