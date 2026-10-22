import type { User, OrderStatus, OrderItem } from '../types';

/**
 * Endereço da API.
 * Padrão: "/api" no mesmo servidor/porta do sistema (funciona em qualquer IP da rede).
 * Pode ser sobrescrito com VITE_API_URL no arquivo frontend/.env.
 */
export const BASE_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

const TOKEN_KEY = 'sga-token';
export const getToken = () => sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string, remember: boolean) => {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    (remember ? sessionStorage : localStorage).removeItem(TOKEN_KEY);
};
export const clearToken = () => { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); };

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
}

// Chamada central: token, JSON, tratamento de erros e expiração de sessão
export const apiFetch = async (endpoint: string, options: RequestInit = {}) => {
    const token = getToken();
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    let response: Response;
    try {
        response = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });
    } catch {
        throw new ApiError('Não foi possível conectar ao servidor. Verifique a rede e se o backend está em execução.', 0);
    }

    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({ message: `Erro HTTP ${response.status}: resposta inválida do servidor.` }));

    if (!response.ok) {
        if ((response.status === 401 || response.status === 403) && /token/i.test(data?.message || '')) {
            clearToken();
            window.dispatchEvent(new Event('gap:session-expired'));
        }
        throw new ApiError(data?.message || 'Ocorreu um erro na resposta da API.', response.status);
    }
    return data;
};

// --- Autenticação ---
export const login = (username: string, password: string): Promise<{ token: string; user: User }> =>
    apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
export const getMe = (): Promise<User> => apiFetch('/auth/me');

// --- CRUD genérico ---
export const getCollection = <T>(collectionName: string): Promise<T[]> => apiFetch(`/${collectionName}`);
export const addDocument = <T>(collectionName: string, data: Partial<T>): Promise<T> =>
    apiFetch(`/${collectionName}`, { method: 'POST', body: JSON.stringify(data) });
export const updateDocument = <T extends { id: string }>(collectionName: string, doc: Partial<T>): Promise<T> =>
    apiFetch(`/${collectionName}/${doc.id}`, { method: 'PUT', body: JSON.stringify(doc) });
export const deleteDocument = (collectionName: string, id: string): Promise<null> =>
    apiFetch(`/${collectionName}/${id}`, { method: 'DELETE' });

// --- Ações específicas ---
export const updateUserPassword = (userId: string, newPassword: string): Promise<void> =>
    apiFetch(`/users/${userId}/password`, { method: 'PATCH', body: JSON.stringify({ password: newPassword }) });
export const updateOrderStatus = (orderId: string, status: OrderStatus): Promise<void> =>
    apiFetch(`/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const updateOrderItems = (orderId: string, items: OrderItem[], comments?: string): Promise<void> =>
    apiFetch(`/orders/${orderId}/items`, { method: 'PUT', body: JSON.stringify(comments === undefined ? { items } : { items, comments }) });
/** Adiciona itens a um pedido PENDENTE (quantidades somadas se o produto já existir). */
export const addOrderItems = (orderId: string, items: OrderItem[]): Promise<void> =>
    apiFetch(`/orders/${orderId}/items`, { method: 'POST', body: JSON.stringify({ items }) });
/** Registra devolução de itens de um pedido autorizado (admin). */
export const addOrderReturn = (orderId: string, items: OrderItem[], reason: string): Promise<any> =>
    apiFetch(`/orders/${orderId}/returns`, { method: 'POST', body: JSON.stringify({ items, reason }) });
/** Estorna (desfaz) uma devolução lançada por engano (admin). */
export const removeOrderReturn = (orderId: string, returnId: string): Promise<any> =>
    apiFetch(`/orders/${orderId}/returns/${returnId}`, { method: 'DELETE' });
export const addProductEntry = (entry: any): Promise<any> =>
    apiFetch('/productEntries', { method: 'POST', body: JSON.stringify(entry) });
export const deleteCategory = (categoryId: string): Promise<null> => apiFetch(`/categories/${categoryId}`, { method: 'DELETE' });

// --- Relatórios (processados no servidor) ---
export interface StockMovementReport {
    period: { start: string; end: string };
    exits: { orderId: string; date: string; productId: string; productName: string; unit: string; quantity: number; sectorName: string; requesterName: string; unitCost: number; totalValue: number; currentStock: number }[];
    topExits: { productId: string; productName: string; unit: string; currentStock: number; totalQuantity: number; totalValue: number; ordersCount: number; sectorsCount: number; topSector: string; lastExit: string }[];
    topReplenished: { productId: string; productName: string; unit: string; currentStock: number; totalQuantity: number; totalValue: number; replenishments: number; suppliers: string[]; invoices: string[]; lastEntry: string; averagePrice: number; minPrice: number; maxPrice: number }[];
    daily: { date: string; exits: number; entries: number }[];
    adjustments?: { countId: string; countName: string; date: string; productId: string; productName: string; unit: string; expected: number; counted: number; quantity: number; unitCost: number; totalValue: number; closedByName: string }[];
    returns?: { orderId: string; date: string; productId: string; productName: string; unit: string; unitLabel: string; quantity: number; unitType: string; packQuantity: number; sectorName: string; reason: string; unitCost: number; unitsPerPack: number; totalValue: number }[];
    totals: { exitQuantity: number; exitValue: number; exitOrders: number; exitProducts: number; returnQuantity?: number; returnValue?: number; returnCount?: number; adjustmentCount?: number; adjustmentQuantity?: number; adjustmentValue?: number; adjustmentLoss?: number; entryQuantity: number; entryValue: number; entryProducts: number; entryDocuments: number };
}
/** Ajustes de inventário do período (para Kardex e inventário contábil). */
export const getStockAdjustments = (start: Date, end: Date): Promise<any[]> =>
    apiFetch(`/reports/adjustments?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);

export const getStockMovementReport = (start: Date, end: Date, filtros: { sector?: string; category?: string; supplier?: string } = {}): Promise<StockMovementReport> =>
    apiFetch(`/reports/stock-movement?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
        + Object.entries(filtros).filter(([, v]) => v).map(([k, v]) => `&${k}=${v}`).join(''));

// --- Inventário (contagem física) ---
export interface StockCountItem {
    productId: any; expectedQuantity: number; expectedLoose: number;
    countedQuantity: number | null; countedLoose: number; countedAt?: string; countedBy?: { name: string }; note?: string;
}
export interface StockCountDoc {
    id: string; name: string; totalItems?: number; countedItems?: number; lastChangeAt?: string; status: 'Em contagem' | 'Conciliado' | 'Cancelado'; blind: boolean;
    scopeCategories: { id: string; name: string }[]; items: StockCountItem[];
    startedBy?: { name: string }; closedBy?: { name: string }; createdAt: string; closedAt?: string; notes?: string;
}
export const listStockCounts = (): Promise<StockCountDoc[]> => apiFetch('/stock-counts');
export const getStockCount = (id: string): Promise<StockCountDoc> => apiFetch(`/stock-counts/${id}`);
export const createStockCount = (body: { name?: string; categories?: string[]; blind?: boolean; notes?: string }): Promise<StockCountDoc> =>
    apiFetch('/stock-counts', { method: 'POST', body: JSON.stringify(body) });
export const countStockItem = (id: string, body: { productId: string; countedQuantity: number | null; countedLoose?: number; note?: string }): Promise<{ item: StockCountItem; lastChangeAt: string; countedItems: number; totalItems: number }> =>
    apiFetch(`/stock-counts/${id}/items`, { method: 'PATCH', body: JSON.stringify(body) });
/** O que outras pessoas contaram desde a última consulta. */
export const getStockCountChanges = (id: string, since?: string): Promise<{ status: string; lastChangeAt: string; totalItems: number; countedItems: number; items: StockCountItem[] }> =>
    apiFetch(`/stock-counts/${id}/changes${since ? `?since=${encodeURIComponent(since)}` : ''}`);
/** Inclui produtos cadastrados depois da abertura da contagem. */
export const syncStockCount = (id: string): Promise<{ added: number; count: StockCountDoc }> =>
    apiFetch(`/stock-counts/${id}/sync`, { method: 'POST', body: JSON.stringify({}) });
export const applyStockCount = (id: string): Promise<{ message: string; adjustments: any[]; count: StockCountDoc }> =>
    apiFetch(`/stock-counts/${id}/apply`, { method: 'POST', body: JSON.stringify({}) });
export const cancelStockCount = (id: string): Promise<StockCountDoc> => apiFetch(`/stock-counts/${id}/cancel`, { method: 'POST', body: JSON.stringify({}) });

// --- Indicadores, patrimônio com análise e e-mail mensal ---
export const getIndicators = (ref?: string, months = 12): Promise<any> => apiFetch(`/reports/indicators?months=${months}${ref ? `&ref=${ref}` : ''}`);
export const setSectorBudget = (id: string, monthlyBudget: number | null) => apiFetch(`/sectors/${id}/budget`, { method: 'PUT', body: JSON.stringify({ monthlyBudget }) });
export const getPatrimonyAnalysis = (parado = 24): Promise<any> => apiFetch(`/reports/patrimony-analysis?parado=${parado}`);
export const saveDepreciationRules = (regras: any[]): Promise<any[]> => apiFetch('/reports/depreciation-rules', { method: 'PUT', body: JSON.stringify({ regras }) });
export const getEmailStatus = (): Promise<any> => apiFetch('/admin/email-status');
export const sendTestEmail = (para?: string): Promise<any> => apiFetch('/admin/email-test', { method: 'POST', body: JSON.stringify({ para }) });

// --- Duplicados e pasta de dados ---
export const getDuplicates = (limite = 0.75): Promise<any[]> => apiFetch(`/products/duplicates?limite=${limite}`);
export const mergeProducts = (keepId: string, mergeIds: string[]): Promise<any> => apiFetch('/products/merge', { method: 'POST', body: JSON.stringify({ keepId, mergeIds }) });
export const markDistinct = (id: string, others: string[]) => apiFetch(`/products/${id}/distinct`, { method: 'POST', body: JSON.stringify({ others }) });
export const getDataStatus = (): Promise<any> => apiFetch('/admin/data-status');
export const recoverPhotos = (pasta?: string): Promise<any> => apiFetch('/admin/recover-photos', { method: 'POST', body: JSON.stringify({ pasta }) });

// --- Lista de compras e padronização de unidades ---
export const getPurchaseSuggestion = (p: { dias?: number; janela?: number; limite?: number; todos?: boolean } = {}): Promise<any> =>
    apiFetch(`/reports/purchase-suggestion?dias=${p.dias || 30}&janela=${p.janela || 90}&limite=${p.limite ?? 20}${p.todos ? '&todos=1' : ''}`);
export const getUnitsSummary = (): Promise<{ unit: string; count: number; exemplos: string[]; sugestao: string | null }[]> => apiFetch('/products/units-summary');
export const mergeUnits = (from: string[], to: string): Promise<{ message: string; alterados: number }> =>
    apiFetch('/products/units-merge', { method: 'POST', body: JSON.stringify({ from, to }) });

// --- Fotos dos produtos ---
export const uploadProductPhoto = async (productId: string, foto: Blob, miniatura: Blob, origem: 'manual' | 'camera' | 'codigo_de_barras') => {
    const form = new FormData();
    const ext = (b: Blob) => (b.type === 'image/webp' ? 'webp' : 'jpg');
    form.append('photo', foto, `foto.${ext(foto)}`);
    form.append('thumb', miniatura, `miniatura.${ext(miniatura)}`);
    form.append('source', origem);
    return apiFetch(`/products/${productId}/photo`, { method: 'POST', body: form }) as Promise<{ photo: any }>;
};
export const deleteProductPhoto = (productId: string) => apiFetch(`/products/${productId}/photo`, { method: 'DELETE' });
export const suggestProductPhoto = (ean: string): Promise<{ sugestoes: { url: string; fonte: string; nome: string }[]; message?: string }> =>
    apiFetch(`/products/photo-suggestion?ean=${encodeURIComponent(ean)}`);
/** Baixa a imagem sugerida pelo servidor (os sites de origem não liberam leitura direta pelo navegador). */
export const fetchSuggestedImage = async (url: string): Promise<Blob> => {
    const token = getToken();
    const r = await fetch(`${BASE_URL}/products/photo-proxy?url=${encodeURIComponent(url)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Não foi possível baixar a imagem sugerida.');
    return r.blob();
};

// --- Segurança, backup e auditoria ---
export const changePassword = (currentPassword: string, newPassword: string): Promise<{ message: string }> =>
    apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
export const getBackupStatus = (): Promise<any> => apiFetch('/admin/backup-status');
export const runBackupNow = (): Promise<any> => apiFetch('/admin/backup-now', { method: 'POST', body: JSON.stringify({}) });
export const getAuditLog = (params: { q?: string; entidade?: string; limit?: number } = {}): Promise<any[]> => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();
    return apiFetch(`/admin/audit${qs ? `?${qs}` : ''}`);
};

// --- Configurações ajustáveis pela tela ---
export interface AppSettings { reservaExpiraDias: number; avisarAprovacaoPorEmail: boolean }
export const getAppSettings = (): Promise<AppSettings> => apiFetch('/admin/settings');
export const saveAppSettings = (s: Partial<AppSettings>): Promise<AppSettings> => apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify(s) });
export const expireReservationsNow = (): Promise<{ expiradas: number; desligado?: boolean; dias?: number }> => apiFetch('/admin/expire-reservations', { method: 'POST', body: JSON.stringify({}) });

// --- Notificações (sino do cabeçalho) ---
export interface AppNotification { id: string; tipo: 'sucesso' | 'aviso' | 'erro'; titulo: string; mensagem: string; quando: string; link?: string }
export const getNotifications = (): Promise<AppNotification[]> => apiFetch('/notifications');

// --- Administração de dados ---
export const downloadBackup = async (): Promise<void> => {
    const res = await fetch(`${BASE_URL}/admin/export`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error('Falha ao gerar o backup.');
    const blob = await res.blob();
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'gap_backup.json';
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
};
export const restoreBackup = (files: File[], mode: 'merge' | 'replace'): Promise<any> => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f, f.name));
    fd.append('mode', mode);
    return apiFetch('/admin/restore', { method: 'POST', body: fd });
};
export const getDbStatus = (): Promise<{ database: string; host: string; counts: { collection: string; label: string; count: number }[] }> => apiFetch('/admin/db-status');
export const importPlanilha = (file?: File): Promise<any> => {
    const fd = new FormData();
    if (file) fd.append('file', file);
    return apiFetch('/admin/import-planilha', { method: 'POST', body: fd });
};
export const performImport = (data: any): Promise<void> => apiFetch('/admin/import', { method: 'POST', body: JSON.stringify(data) });
export const performExport = (): Promise<any> => apiFetch('/admin/export');

export const importPatrimoniesCSV = (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch('/patrimony/import', { method: 'POST', body: formData });
};
export const parseProductEntryXML = (file: File): Promise<any> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch('/productEntries/parse-xml', { method: 'POST', body: formData });
};
export interface CnpjLookup {
    found: boolean; cnpj: string; message?: string;
    existing?: { id: string; name: string; tradeName: string };
    name?: string; tradeName?: string; phone?: string; email?: string; address?: string; city?: string; state?: string; status?: string; activity?: string;
}
/** Dados públicos do CNPJ (Receita, via BrasilAPI) para pré-preencher o cadastro do fornecedor. */
export const lookupCnpj = (cnpj: string): Promise<CnpjLookup> => apiFetch(`/suppliers/lookup-cnpj/${encodeURIComponent(cnpj)}`);

export interface AccessKeyInfo {
    ok: boolean; key: string; state: string; documentType: 'NF-e' | 'NFC-e' | 'Cupom';
    model: string; series: string; number: string; cnpj: string; cnpjFormatted: string; issueMonth: string;
    supplier: { id: string; name: string; tradeName: string } | null;
    duplicate: { id: string; invoiceNumber: string; issueDate: string } | null;
}
/** Lê a chave de acesso do cupom/NF-e (digitada ou colada do link do QR Code). */
export const parseAccessKey = (key: string): Promise<AccessKeyInfo> =>
    apiFetch('/productEntries/parse-key', { method: 'POST', body: JSON.stringify({ key }) });

/** Busca um produto pelo código de barras (leitor). */
export const findProductByBarcode = (code: string): Promise<any> =>
    apiFetch(`/productEntries/by-barcode/${encodeURIComponent(code)}`);

export const finalizeProductEntryImport = (data: any): Promise<any> =>
    apiFetch('/productEntries/finalize-import', { method: 'POST', body: JSON.stringify(data) });

// --- Entrega e recibo digital (substitui a assinatura em papel) ---
export interface DigitalReceipt {
    id: string; protocol: string; sectorName: string; requesterName: string;
    authorizedAt: string; authorizedByName: string; deliveredAt: string | null; deliveredByName: string;
    items: { name: string; quantity: number; unit: string }[];
    receipt: { confirmedAt: string; confirmedByName: string; method: string } | null;
}
/** Marca a entrega e devolve o link/QR para o solicitante confirmar. */
export const markOrderDelivered = (orderId: string): Promise<{ order: any; receiptToken: string; receiptPath: string }> =>
    apiFetch(`/orders/${orderId}/deliver`, { method: 'POST', body: JSON.stringify({}) });
/** Confirma o recebimento no balcão (assinatura na tela do tablet). */
export const confirmReceiptAtCounter = (orderId: string, confirmedByName: string, signature?: string): Promise<any> =>
    apiFetch(`/orders/${orderId}/receipt`, { method: 'POST', body: JSON.stringify({ confirmedByName, signature }) });
export const getPublicReceipt = (token: string): Promise<DigitalReceipt> =>
    fetch(`${BASE_URL}/public/receipt/${encodeURIComponent(token)}`).then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || 'Recibo não encontrado.');
        return d;
    });
export const confirmPublicReceipt = (token: string, confirmedByName: string, signature?: string) =>
    fetch(`${BASE_URL}/public/receipt/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmedByName, signature }) })
        .then(async (r) => {
            const d = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(d.message || 'Não foi possível confirmar.');
            return d as { message: string; receipt: DigitalReceipt };
        });

// --- Público: pedido pelo QR do setor (sem login) ---
export interface PublicCatalog {
    sector: { id: string; name: string };
    knownRequesters?: { name: string; contact: string }[];
    products: { id: string; name: string; description: string; unit: string; categoryName: string; available: boolean; availablePacks: number; availableFractions: number; looseQuantity: number; fractionUnit: string; unitsPerPack: number; thumbUrl?: string }[];
}
export const getPublicCatalog = (token: string): Promise<PublicCatalog> =>
    fetch(`${BASE_URL}/public/request/${encodeURIComponent(token)}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Não foi possível abrir o formulário do setor.');
        return data;
    });
export const sendPublicRequest = (token: string, body: { requesterName: string; requesterContact?: string; comments?: string; items: { productId: string; quantity: number; unitType?: string }[] }) =>
    fetch(`${BASE_URL}/public/request/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(async (r) => {
            const data = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(data.message || 'Não foi possível enviar o pedido.');
            return data as { message: string; protocol: string; sector: string; items: number };
        });

/** Gera um código novo para o QR do setor (invalida o cartaz antigo). */
export const regenerateSectorToken = (sectorId: string): Promise<any> =>
    apiFetch(`/sectors/${sectorId}/request-token`, { method: 'POST', body: JSON.stringify({}) });

// --- Público (QR Code das etiquetas) ---
export const getPublicLabel = (productId: string, orderId?: string | null) =>
    fetch(`${BASE_URL}/public/label/${productId}${orderId ? `?orderId=${orderId}` : ''}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Etiqueta não encontrada.');
        return data;
    });

export interface PublicPatrimony {
    patrimony: { id: string; tagNumber: string; name: string; description: string; status: string; quantity: number; classification: string; invoiceNumber: string;
        acquisitionDate: string | null; sectorName: string; locationName: string; responsibleName: string; notes: string; updatedAt?: string | null };
    movements: { id: string; status: string; createdAt: string; from: string; to: string; reason: string }[];
}
/** Dados públicos de um bem (QR Code da plaqueta). Aceita ID ou número da etiqueta. */
export const getPublicPatrimony = (key: string): Promise<PublicPatrimony> =>
    fetch(`${BASE_URL}/public/patrimony/${encodeURIComponent(key)}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Bem patrimonial não encontrado.');
        return data;
    });
