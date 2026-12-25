import { useCallback, useEffect, useState } from 'react';

/**
 * Rotas com endereço próprio: cada tela tem uma URL, o botão Voltar do navegador
 * funciona e é possível enviar um link direto (ex.: /pedidos) por e-mail ou WhatsApp.
 */
export const ROUTES: Record<string, string> = {
    home: '/',
    orders: '/pedidos',
    'new-order': '/pedidos/novo',
    products: '/produtos',
    entries: '/entradas',
    'notas-fiscais': '/notas-fiscais',
    'purchase-orders': '/pedidos-de-compra',
    'purchase-requests': '/solicitacoes-de-compra',
    inventory: '/inventario',
    'conference-list': '/conferencia-de-lista',
    labels: '/etiquetas',
    'request-form': '/formulario-pedido',
    suppliers: '/fornecedores',
    sectors: '/setores',
    patrimony: '/patrimonio',
    'patrimony-fichas': '/patrimonio/fichas',
    'patrimony-movements': '/patrimonio/movimentacoes',
    'my-assets': '/meus-bens',
    'patrimony-maintenance': '/patrimonio/manutencao',
    'patrimony-terms': '/patrimonio/termos',
    'patrimony-loans': '/patrimonio/emprestimos',
    validity: '/validades',
    services: '/servicos',
    'patrimony-inventory': '/patrimonio/inventario',
    'patrimony-sectors': '/patrimonio/setores',
    'patrimony-locations': '/patrimonio/locais',
    'patrimony-responsibles': '/patrimonio/responsaveis',
    reports: '/relatorios',
    users: '/usuarios',
    settings: '/configuracoes',
    audit: '/auditoria',
    diagnostics: '/diagnostico',
};

const VIEW_BY_PATH = Object.fromEntries(Object.entries(ROUTES).map(([view, path]) => [path, view]));

export const pathToView = (path: string) => {
    const limpo = path.replace(/\/+$/, '') || '/';
    return VIEW_BY_PATH[limpo] || (limpo === '/' ? 'home' : '');
};

export const viewToPath = (view: string) => ROUTES[view] || '/';

/** Lê e remove um parâmetro da URL atual (ex.: ?pedido=<id> vindo do Início ou de um link). */
export const takeQueryParam = (name: string) => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get(name);
    if (value !== null) {
        params.delete(name);
        const rest = params.toString();
        window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : ''));
    }
    return value;
};

/** Estado da tela atual sincronizado com a URL (sem dependências externas). */
export const useRoute = (fallback = 'home') => {
    const [view, setView] = useState(() => pathToView(window.location.pathname) || fallback);

    useEffect(() => {
        const onPop = () => setView(pathToView(window.location.pathname) || fallback);
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, [fallback]);

    // Aceita parâmetros: navigate('orders?pedido=<id>') abre a tela já no pedido (link direto)
    const navigate = useCallback((destino: string, { replace = false } = {}) => {
        const [novaView, query] = destino.split('?');
        const url = viewToPath(novaView) + (query ? `?${query}` : '');
        if (`${window.location.pathname}${window.location.search}` !== url) {
            window.history[replace ? 'replaceState' : 'pushState']({ view: novaView }, '', url);
        }
        setView(novaView);
    }, []);

    return [view, navigate] as const;
};
