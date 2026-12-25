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
        // tela nova com servidor antigo: a interface atualiza sozinha, o servidor só depois de reiniciado
        const antigo = response.status === 404 && /^Rota da API não encontrada/.test(data?.message || '');
        throw Object.assign(new ApiError(antigo ? 'O servidor do GAP ainda está na versão anterior. Feche e abra o GAP de novo (ou reinicie o computador servidor) e atualize a página.' : data?.message || 'Ocorreu um erro na resposta da API.', response.status), { data });
    }
    return data;
};

// --- Autenticação ---
export const login = (username: string, password: string): Promise<{ token: string; user: User }> =>
    apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
export const getMe = (): Promise<User> => apiFetch('/auth/me');

// --- CRUD genérico ---
export const getCollection = <T>(collectionName: string): Promise<T[]> => apiFetch(`/${collectionName}`);
export const markPatrimonyLabelsPrinted = (ids: string[]): Promise<{ updated: number }> =>
    apiFetch('/patrimony/labels-printed', { method: 'POST', body: JSON.stringify({ ids }) });

export const addDocument = <T>(collectionName: string, data: Partial<T>): Promise<T> =>
    apiFetch(`/${collectionName}`, { method: 'POST', body: JSON.stringify(data) });
export const updateDocument = <T extends { id: string }>(collectionName: string, doc: Partial<T>): Promise<T> =>
    apiFetch(`/${collectionName}/${doc.id}`, { method: 'PUT', body: JSON.stringify(doc) });
export const deleteDocument = (collectionName: string, id: string): Promise<null> =>
    apiFetch(`/${collectionName}/${id}`, { method: 'DELETE' });

// --- Ações específicas ---
export const updateUserPassword = (userId: string, newPassword: string): Promise<void> =>
    apiFetch(`/users/${userId}/password`, { method: 'PATCH', body: JSON.stringify({ password: newPassword }) });
export const updateOrderStatus = (orderId: string, status: OrderStatus, reason?: string): Promise<void> =>
    apiFetch(`/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify(reason ? { status, reason } : { status }) });
export const updateOrderItems = (orderId: string, items: OrderItem[], comments?: string): Promise<void> =>
    apiFetch(`/orders/${orderId}/items`, { method: 'PUT', body: JSON.stringify(comments === undefined ? { items } : { items, comments }) });
/** Adiciona itens a um pedido PENDENTE (quantidades somadas se o produto já existir). */
export const addOrderItems = (orderId: string, items: OrderItem[]): Promise<void> =>
    apiFetch(`/orders/${orderId}/items`, { method: 'POST', body: JSON.stringify({ items }) });
/** Registra devolução de itens de um pedido autorizado (admin). */
export const addOrderReturn = (orderId: string, items: OrderItem[], reason: string): Promise<any> =>
    apiFetch(`/orders/${orderId}/returns`, { method: 'POST', body: JSON.stringify({ items, reason }) });
/** Estorna (desfaz) uma devolução lançada por engano (admin). */
export const cancelOrder = (orderId: string, reason: string): Promise<any> =>
    apiFetch(`/orders/${orderId}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });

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
    daily: { date: string; exits: number; entries: number; returns?: number }[];
    adjustments?: { countId: string; countName: string; date: string; productId: string; productName: string; unit: string; expected: number; counted: number; quantity: number; unitCost: number; totalValue: number; closedByName: string }[];
    returns?: { orderId: string; date: string; productId: string; productName: string; unit: string; unitLabel: string; quantity: number; unitType: string; packQuantity: number; sectorName: string; reason: string; unitCost: number; unitsPerPack: number; totalValue: number }[];
    totals: { exitQuantity: number; exitValue: number; exitOrders: number; exitDirect?: number; exitProducts: number; returnQuantity?: number; returnValue?: number; returnCount?: number; adjustmentCount?: number; adjustmentQuantity?: number; adjustmentValue?: number; adjustmentLoss?: number; entryQuantity: number; entryValue: number; entryProducts: number; entryDocuments: number };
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
export const getPurchaseSuggestion = (p: { dias?: number; janela?: number; limite?: number; prazo?: number; todos?: boolean } = {}): Promise<any> =>
    apiFetch(`/reports/purchase-suggestion?dias=${p.dias || 30}&janela=${p.janela || 90}&limite=${p.limite ?? 0}&prazo=${p.prazo || 15}${p.todos ? '&todos=1' : ''}`);
export const getUnitsSummary = (): Promise<{ unit: string; count: number; exemplos: string[]; sugestao: string | null }[]> => apiFetch('/products/units-summary');
export const mergeUnits = (from: string[], to: string): Promise<{ message: string; alterados: number }> =>
    apiFetch('/products/units-merge', { method: 'POST', body: JSON.stringify({ from, to }) });

// --- Fotos dos produtos ---
// --- Apelidos de produtos ---
export interface AliasSuggestion { alias: string; origem: 'dicionário' | 'aprendido' | 'produto parecido' }
export const getAliasSuggestions = (names: string[], current: string[] = []): Promise<{ name: string; suggestions: AliasSuggestion[] }[]> =>
    apiFetch('/products/alias-suggestions', { method: 'POST', body: JSON.stringify({ names, current }) });
export interface AliasReviewItem { id: string; name: string; description: string; category: string; suggestions: AliasSuggestion[] }
export const getAliasReview = (): Promise<{ totalSemApelido: number; items: AliasReviewItem[] }> => apiFetch('/products/alias-review');
export const applyAliases = (items: { id: string; aliases: string[] }[]): Promise<{ atualizados: number }> =>
    apiFetch('/products/aliases-apply', { method: 'POST', body: JSON.stringify({ items }) });

/** O navegador conta ao servidor um erro que só acontece no aparelho (vai para o log). Nunca atrapalha o usuário. */
export const reportClientError = (onde: string, etapa: string, mensagem: string, detalhes = '') => {
    try { apiFetch('/client-errors', { method: 'POST', body: JSON.stringify({ onde, etapa, mensagem, detalhes }) }).catch(() => {}); } catch { /* ignora */ }
};
/**
 * Envio de foto pensado para celular na rede da escola: tem tempo limite, tenta de novo uma vez se a
 * conexão cair e explica o motivo em linguagem simples. Qualquer falha é registrada no log do servidor
 * (aparelho, etapa, tamanho) para o TI descobrir a causa sem depender do relato do usuário.
 */
const enviarFoto = async (onde: string, endpoint: string, foto: Blob, miniatura: Blob, origem: string, credito = '') => {
    const montar = () => {
        const form = new FormData();
        const ext = (b: Blob) => (b.type === 'image/webp' ? 'webp' : 'jpg');
        form.append('photo', foto, `foto.${ext(foto)}`);
        form.append('thumb', miniatura, `miniatura.${ext(miniatura)}`);
        form.append('source', origem);
        if (credito) form.append('credit', credito);
        return form;
    };
    const detalhes = `foto ${Math.round(foto.size / 1024)} KB ${foto.type}; miniatura ${Math.round(miniatura.size / 1024)} KB`;
    let ultima: any;
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
        const ctl = new AbortController();
        const timer = window.setTimeout(() => ctl.abort(), 90_000);
        try {
            return await apiFetch(endpoint, { method: 'POST', body: montar(), signal: ctl.signal }) as { photo: any };
        } catch (e: any) {
            ultima = e;
            const rede = e?.status === 0 || e?.name === 'AbortError';
            if (!(rede && tentativa === 1)) break;           // só repete falha de rede/tempo
            await new Promise((r) => setTimeout(r, 1500));
        } finally { window.clearTimeout(timer); }
    }
    const st = ultima?.status;
    const msg = ultima?.name === 'AbortError' ? 'O envio demorou demais e foi interrompido. Confira o Wi-Fi e tente de novo.'
        : st === 0 ? 'Sem conexão com o sistema. Confira se o celular está no Wi-Fi da escola e tente de novo.'
        : st === 413 ? 'A foto ficou grande demais para o servidor. Tente de novo com uma foto menor.'
        : st === 415 || st === 400 ? (ultima.message || 'O servidor não aceitou o formato da foto.')
        : st === 401 || st === 403 ? ultima.message
        : `O servidor não conseguiu salvar a foto (erro ${st || 'desconhecido'}). Avise o TI.`;
    reportClientError(onde, 'enviar', `HTTP ${st ?? ultima?.name ?? '?'}: ${ultima?.message || ''}`, detalhes);
    throw Object.assign(new ApiError(msg, st ?? 0), { amigavel: true, enviado: true });
};
export const uploadProductPhoto = (productId: string, foto: Blob, miniatura: Blob, origem: 'manual' | 'camera' | 'codigo_de_barras' | 'internet', credito = '') =>
    enviarFoto('foto-produto', `/products/${productId}/photo`, foto, miniatura, origem, credito);
export interface ImagemSugerida { url: string; fonte: string; nome: string; autor: string; licenca: string; licencaUrl: string; paginaOrigem: string }
/** Imagens livres (Openverse e Wikimedia Commons) pelo NOME do produto; só sugere. */
export const suggestPhotosByName = (nome: string, termo = ''): Promise<{ termo: string; sugestoes: ImagemSugerida[]; aviso?: string }> =>
    apiFetch(`/products/photo-suggestion-name?q=${encodeURIComponent(nome)}${termo ? `&term=${encodeURIComponent(termo)}` : ''}`);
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
export interface AppSettings { reservaExpiraDias: number; avisarAprovacaoPorEmail: boolean; retiradaDias: number[]; solicitanteMovimentaDireto: boolean; estoqueBaixoGeral: number; origemCompras: string }
export const getPublicInfo = (): Promise<{ retiradaDias: number[] }> => fetch(`${BASE_URL}/public/info`).then((r) => { if (!r.ok) throw new Error('info'); return r.json(); });
export const getAppSettings = (): Promise<AppSettings> => apiFetch('/admin/settings');
export const saveAppSettings = (s: Partial<AppSettings>): Promise<AppSettings> => apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify(s) });
export const expireReservationsNow = (): Promise<{ expiradas: number; desligado?: boolean; dias?: number }> => apiFetch('/admin/expire-reservations', { method: 'POST', body: JSON.stringify({}) });

// --- Notificações (sino do cabeçalho) ---
export interface AppNotification { id: string; tipo: 'sucesso' | 'aviso' | 'erro'; titulo: string; mensagem: string; quando: string; link?: string; alerta?: boolean }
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
export interface BackupCheck { collections: { collection: string; label: string; received: number }[]; avisos: { nivel: 'erro' | 'aviso'; texto: string }[]; ok: boolean; ignored?: string[] }
/** Confere os arquivos de backup sem gravar nada. */
export const checkBackup = (files: File[]): Promise<BackupCheck> => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f, f.name));
    return apiFetch('/admin/restore/check', { method: 'POST', body: fd });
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

export interface CouponLookupError { message: string; motivo?: string; link?: string }
/** Itens do cupom fiscal (NFC-e): link do QR Code, chave ou texto da página colado. Devolve a mesma conferência do XML. */
export const lookupCoupon = (input: string): Promise<any> => apiFetch('/productEntries/coupon-lookup', { method: 'POST', body: JSON.stringify({ input }) });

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
    products: { id: string; name: string; description: string; details?: string; aliases?: string[]; unit: string; categoryName: string; available: boolean; availablePacks: number; availableFractions: number; looseQuantity: number; fractionUnit: string; unitsPerPack: number; thumbUrl?: string }[];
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

export interface PublicPatrimonyHit { thumbUrl?: string; tagNumber: string; name: string; classification: string; status: string; sectorName: string; locationName: string }
export interface PublicPatrimonySearch { categorias: { name: string; raw: string; total: number }[]; resultados: PublicPatrimonyHit[]; limite: number }
/** Consulta pública de bens (sem login): por nome/etiqueta e/ou categoria. */
export const searchPublicPatrimony = (q: string, categoria?: string): Promise<PublicPatrimonySearch> => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (categoria !== undefined) params.set('categoria', categoria);
    return fetch(`${BASE_URL}/public/patrimony-search?${params}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Não foi possível consultar agora.');
        return data;
    });
};

// ── Meus bens (solicitante) ──────────────────────────────────────────────────
export interface MyAssetsData { bens: any[]; meusSetores: string[]; setores: any[]; locais: any[] }
export const getMyAssets = (): Promise<MyAssetsData> => apiFetch('/patrimony/mine');
export const listMyMovements = (): Promise<any[]> => apiFetch('/patrimony-movements/mine');
export const requestAssetMove = (d: { patrimonyId: string; destinationSector: string; destinationLocation?: string; reason?: string }): Promise<any> =>
    apiFetch('/patrimony-movements', { method: 'POST', body: JSON.stringify(d) });
export const cancelAssetMove = (id: string): Promise<any> => apiFetch(`/patrimony-movements/${id}/cancel`, { method: 'POST' });

// ── Histórico, foto e manutenção do bem ──────────────────────────────────────
export interface AssetEvent { id: string; type: string; description: string; byName?: string; createdAt: string; changes?: any }
export const getAssetHistory = (id: string): Promise<AssetEvent[]> => apiFetch(`/patrimony/${id}/history`);
export const uploadAssetPhoto = (id: string, foto: Blob, miniatura: Blob, origem: 'manual' | 'camera') =>
    enviarFoto('foto-bem', `/patrimony/${id}/photo`, foto, miniatura, origem);
export const deleteAssetPhoto = (id: string) => apiFetch(`/patrimony/${id}/photo`, { method: 'DELETE' });

export interface Maintenance {
    id: string; patrimonyId: any; tagNumber: string; bemName: string; problem: string; kind: 'Corretiva' | 'Preventiva';
    status: 'Aberto' | 'Em andamento' | 'Aguardando peça' | 'Concluído' | 'Cancelado'; provider: string; expectedDate?: string; cost: number;
    resolution: string; openedByName: string; createdAt: string; closedAt?: string;
    updates: { text: string; status: string; byName: string; at: string }[];
}
export const listMaintenance = (status?: string): Promise<Maintenance[]> => apiFetch(`/patrimony-maintenance${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export const listMaintenanceOfAsset = (patrimonyId: string): Promise<Maintenance[]> => apiFetch(`/patrimony-maintenance?patrimonyId=${encodeURIComponent(patrimonyId)}`);
export const listMyMaintenance = (): Promise<Maintenance[]> => apiFetch('/patrimony-maintenance/mine');
export const openMaintenance = (d: { patrimonyId: string; problem: string; kind?: string; provider?: string; expectedDate?: string }): Promise<Maintenance> =>
    apiFetch('/patrimony-maintenance', { method: 'POST', body: JSON.stringify(d) });
export const updateMaintenance = (id: string, d: Partial<{ status: string; provider: string; expectedDate: string; cost: number; resolution: string; text: string }>): Promise<Maintenance> =>
    apiFetch(`/patrimony-maintenance/${id}`, { method: 'PUT', body: JSON.stringify(d) });
export const deleteMaintenance = (id: string) => apiFetch(`/patrimony-maintenance/${id}`, { method: 'DELETE' });

// ── Conferência (inventário) por sala ────────────────────────────────────────
export interface InvCounts { esperados: number; encontrados: number; faltam: number; foraDoLugar: number; desconhecidos: number }
export interface InvItem { patrimonyId: string; tagNumber: string; name: string; classification: string; status: string; expected: boolean; found: boolean; foundAt?: string; foundByName?: string; fromLocationName?: string; fromSectorName?: string; resolution?: string }
export interface InventorySummary { id: string; locationId: string; locationName: string; status: 'Aberta' | 'Concluída' | 'Cancelada'; startedByName: string; createdAt: string; closedAt: string | null; counts: InvCounts }
export interface InventoryFull extends InventorySummary { items: InvItem[]; unknown: { tag: string; at: string }[] }
export type ScanResult = { resultado: 'encontrado' | 'repetido' | 'fora_do_lugar' | 'desconhecido'; tag: string; item: InvItem | null; counts: InvCounts };
export const listInventories = (): Promise<InventorySummary[]> => apiFetch('/patrimony-inventories');
export const createInventory = (locationId: string): Promise<InventoryFull> => apiFetch('/patrimony-inventories', { method: 'POST', body: JSON.stringify({ locationId }) });
export const getInventory = (id: string): Promise<InventoryFull> => apiFetch(`/patrimony-inventories/${id}`);
export const scanInventory = (id: string, code: string): Promise<ScanResult> => apiFetch(`/patrimony-inventories/${id}/scan`, { method: 'POST', body: JSON.stringify({ code }) });
export const markInventory = (id: string, patrimonyId: string, found: boolean): Promise<{ counts: InvCounts }> => apiFetch(`/patrimony-inventories/${id}/mark`, { method: 'POST', body: JSON.stringify({ patrimonyId, found }) });
export const removeInventoryUnknown = (id: string, tag: string): Promise<{ counts: InvCounts }> => apiFetch(`/patrimony-inventories/${id}/unknown/remove`, { method: 'POST', body: JSON.stringify({ tag }) });
export const finishInventory = (id: string, mover: string[]): Promise<InventoryFull> => apiFetch(`/patrimony-inventories/${id}/finish`, { method: 'POST', body: JSON.stringify({ mover }) });
export const cancelInventory = (id: string): Promise<InventorySummary> => apiFetch(`/patrimony-inventories/${id}/cancel`, { method: 'POST' });

export interface PublicPatrimony {
    history?: { type: string; description: string; at: string }[];
    patrimony: { photoUrl?: string; id: string; tagNumber: string; name: string; description: string; status: string; quantity: number; classification: string; invoiceNumber: string;
        acquisitionDate: string | null; sectorName: string; locationName: string; responsibleName: string; notes: string; updatedAt?: string | null };
    movements: { id: string; status: string; createdAt: string; from: string; to: string; reason: string }[];
}
/** Dados públicos de um bem (QR Code da plaqueta). Aceita ID ou número da etiqueta. */
export interface PublicStorage {
    location: { id: string; name: string; kind: string; note: string; updatedAt?: string };
    items: { id: string; name: string; description: string; details?: string; aliases?: string[]; categoryName: string; unit: string; quantity: number; looseQuantity: number; fractionUnit: string; inStock: boolean; thumbUrl: string }[];
}
export const getPublicStorage = (id: string): Promise<PublicStorage> =>
    fetch(`${BASE_URL}/public/storage/${encodeURIComponent(id)}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Local não encontrado.');
        return data;
    });

export interface PublicStock {
    updatedAt: string; total: number; inStock: number;
    items: { id: string; name: string; description: string; details?: string; aliases?: string[]; categoryId: string; categoryName: string; unit: string; status: 'ok' | 'low' | 'out'; inStock: boolean; thumbUrl: string; location: string }[];
}
export const getPublicStock = (): Promise<PublicStock> =>
    fetch(`${BASE_URL}/public/stock`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Não foi possível consultar o estoque.');
        return data;
    });

export const getPublicPatrimony = (key: string): Promise<PublicPatrimony> =>
    fetch(`${BASE_URL}/public/patrimony/${encodeURIComponent(key)}`).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || 'Bem patrimonial não encontrado.');
        return data;
    });

// ── Pedidos de compra (por fornecedor) e conciliação com a nota ──────────────
// --- Solicitações de compra ---
export interface SimilarEmEstoque { id: string; name: string; description: string; category: string; unit: string; barcode: string; quantity: number; looseQuantity: number; reserved: number; photoUrl: string; thumbUrl: string; score: number; reorderPoint: number | null }
export const checkPurchaseRequest = (name: string, description = ''): Promise<{ similares: SimilarEmEstoque[] }> =>
    apiFetch(`/purchase-requests/check?q=${encodeURIComponent(name)}${description ? `&description=${encodeURIComponent(description)}` : ''}`);
export const createPurchaseRequest = (d: any): Promise<any> => apiFetch('/purchase-requests', { method: 'POST', body: JSON.stringify(d) });
export const listPurchaseRequests = (status?: string): Promise<any[]> => apiFetch(`/purchase-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export interface DadosCompra { mode: 'online' | 'fisica'; expectedArrival?: string; store?: string; trackingCode?: string; note?: string; }
export const setPurchaseRequestStatus = (id: string, status: string, note = '', purchase?: DadosCompra): Promise<any> =>
    apiFetch(`/purchase-requests/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note, ...(purchase ? { purchase } : {}) }) });
export const updatePurchaseRequestForecast = (id: string, d: { expectedArrival?: string; trackingCode?: string; note?: string }): Promise<any> =>
    apiFetch(`/purchase-requests/${id}/forecast`, { method: 'PATCH', body: JSON.stringify(d) });
export const saveSupplierLocation = (id: string, d: { address: string; latitude?: number | null; longitude?: number | null }): Promise<any> => apiFetch(`/suppliers/${id}/location`, { method: 'PATCH', body: JSON.stringify(d) });

export interface EnderecosPendentes { semEndereco: number; comCnpj: number; semCnpj: number }
export interface EnderecoResultado { id: string; nome: string; situacao: 'preenchido' | 'sem-endereco' | 'nao-encontrado'; endereco?: string; mensagem?: string }
export interface EnderecosLote { resultados: EnderecoResultado[]; restantes: number; semCnpj: number; interrompido: string | null }
/** Quantos fornecedores ativos estão sem endereço. */
export const suppliersMissingAddress = (): Promise<EnderecosPendentes> => apiFetch('/suppliers/missing-address');
/** Preenche pelo CNPJ o endereço de um lote de fornecedores sem endereço (a tela repete até acabar). */
export const completeSupplierAddresses = (limite: number, ignorar: string[]): Promise<EnderecosLote> =>
    apiFetch('/suppliers/complete-addresses', { method: 'POST', body: JSON.stringify({ limite, ignorar }) });

export interface ImportacaoEnderecos { lidas: number; preenchidos: number; jaTinham: number; naoEncontrados: number; invalidos: number }
/** Importa um CSV (cnpj;nome;endereco) e preenche só os fornecedores que estão sem endereço. */
export const importSupplierAddresses = (texto: string): Promise<ImportacaoEnderecos> =>
    apiFetch('/suppliers/import-addresses', { method: 'POST', body: JSON.stringify({ texto }) });

export const listPurchaseOrders = (): Promise<any[]> => apiFetch('/purchase-orders');
export const createPurchaseOrder = (d: any): Promise<any> => apiFetch('/purchase-orders', { method: 'POST', body: JSON.stringify(d) });
export const updatePurchaseOrder = (id: string, d: any): Promise<any> => apiFetch(`/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(d) });
export const setPurchaseOrderStatus = (id: string, status: string): Promise<any> => apiFetch(`/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const deletePurchaseOrder = (id: string): Promise<any> => apiFetch(`/purchase-orders/${id}`, { method: 'DELETE' });
export const getPurchaseOrderComparison = (id: string): Promise<any> => apiFetch(`/purchase-orders/${id}/comparison`);
export const reconcilePurchaseOrder = (id: string, entryId: string): Promise<any> => apiFetch(`/purchase-orders/${id}/reconcile`, { method: 'POST', body: JSON.stringify({ entryId }) });
export const unreconcilePurchaseOrder = (id: string, entryId: string): Promise<any> => apiFetch(`/purchase-orders/${id}/reconcile/${entryId}`, { method: 'DELETE' });

// ── Rascunhos de nota lançada à mão ──────────────────────────────────────────
export const listEntryDrafts = (): Promise<any[]> => apiFetch('/entry-drafts');
export const getEntryDraft = (id: string): Promise<any> => apiFetch(`/entry-drafts/${id}`);
/** Cria (sem id) ou atualiza (com id). Devolve null quando o rascunho ficou vazio e não foi guardado. */
export const saveEntryDraft = (id: string | undefined, d: any, keepalive = false): Promise<any | null> =>
    apiFetch(id ? `/entry-drafts/${id}` : '/entry-drafts', { method: id ? 'PUT' : 'POST', body: JSON.stringify(d), keepalive });
export const deleteEntryDraft = (id: string, keepalive = false): Promise<any> => apiFetch(`/entry-drafts/${id}`, { method: 'DELETE', keepalive });

// --- Notas fiscais da Receita (certificado digital da escola) ---
export interface NotaFiscalRec { id: string; chave: string; situacao: 'resumo' | 'completa'; status: 'Nova' | 'Lançada' | 'Ignorada' | 'Cancelada'; emitenteCnpj: string; emitenteNome: string; numero: string; serie: string; emitidaEm?: string; valor: number; temXml: boolean; origem: string; entryId?: string }
export interface FiscalStatus {
    certificado: { instalado: boolean; cnpj?: string; nome?: string; validade?: string; problema?: string };
    config: { ativo: boolean; ambiente: 'producao' | 'homologacao'; cUF: number; cienciaAutomatica: boolean; tlsSemVerificar: boolean };
    ultimaConsultaEm?: string; proximaConsultaEm?: string; ultimoErro?: string; novas: number; semXml: number;
}
export const getFiscalStatus = (): Promise<FiscalStatus> => apiFetch('/fiscal/status');
export const saveFiscalConfig = (c: Partial<FiscalStatus['config']>): Promise<any> => apiFetch('/fiscal/config', { method: 'PUT', body: JSON.stringify(c) });
export const installFiscalCertificate = (file: File, senha: string): Promise<any> => {
    const fd = new FormData(); fd.append('file', file, file.name); fd.append('senha', senha);
    return apiFetch('/fiscal/certificado', { method: 'POST', body: fd });
};
export const removeFiscalCertificate = (): Promise<any> => apiFetch('/fiscal/certificado', { method: 'DELETE' });
export const syncFiscalNow = (): Promise<{ ok: boolean; novos?: number; liberadas?: number; erro?: string; motivo?: string; proximaConsultaEm?: string }> => apiFetch('/fiscal/sincronizar', { method: 'POST', body: JSON.stringify({}) });
export const listNotasFiscais = (status?: string): Promise<NotaFiscalRec[]> => apiFetch(`/fiscal/notas${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export const fetchNotaPorChave = (key: string): Promise<NotaFiscalRec> => apiFetch('/fiscal/buscar-chave', { method: 'POST', body: JSON.stringify({ key }) });
export const liberarNotaFiscal = (id: string): Promise<NotaFiscalRec> => apiFetch(`/fiscal/notas/${id}/liberar`, { method: 'POST', body: JSON.stringify({}) });
export const analisarNotaFiscal = (id: string): Promise<any> => apiFetch(`/fiscal/notas/${id}/analisar`, { method: 'POST', body: JSON.stringify({}) });
export const getEspelhoNota = (id: string): Promise<{ chave: string; xml: string }> => apiFetch(`/fiscal/notas/${id}/espelho`);
export const setStatusNotaFiscal = (id: string, status: 'Ignorada' | 'Nova'): Promise<NotaFiscalRec> => apiFetch(`/fiscal/notas/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const setStatusVariasNotas = (ids: string[], status: 'Ignorada' | 'Nova'): Promise<{ alteradas: number }> => apiFetch('/fiscal/notas', { method: 'PATCH', body: JSON.stringify({ ids, status }) });
export const downloadNotaXml = async (id: string, chave: string): Promise<void> => {
    const res = await fetch(`${BASE_URL}/fiscal/notas/${id}/xml`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Não foi possível baixar o XML.');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `NFe${chave}.xml` });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};

export interface PedidosDoProduto {
    limite: number;
    material: null | { total: number; itens: { id: string; protocolo: string; data: string; situacao: string; setor: string; solicitante: string; origem: string; quantidade: number; quantidadeFracionada: number; devolvida: number; devolvidaFracionada: number }[] };
    compra: null | { total: number; itens: { id: string; numero: string; data: string; situacao: string; fornecedor: string; quantidade: number; preco: number; recebido: number }[] };
    solicitacoes: null | { total: number; itens: { id: string; numero: string; data: string; situacao: string; urgencia: string; quantidade: number; unidade: string; setor: string; solicitante: string }[] };
}
/** Pedidos de material, pedidos de compra e solicitações de compra ligados a um produto (cada bloco só vem se o perfil pode ver). */
export const getProductLinkedOrders = (productId: string): Promise<PedidosDoProduto> => apiFetch(`/products/${productId}/linked-orders`);

// ---- Conferência de lista × estoque ----
export interface ConferenceSuggestion { id: string; name: string; description: string; unit: string; category: string; quantity: number; looseQuantity: number; score: number; }
export interface ConferenceItem {
    ref: number; page?: number; name: string; brand: string; spec: string; quantity: number | null; unit: string; pack: string; mark: string; note: string; check: string;
    decision: 'Pendente' | 'Vinculado' | 'Novo' | 'Ignorado'; productId: string | null; confirmedQuantity: number | null; userNote: string;
    produto: { id: string; name: string; unit: string; quantity: number; looseQuantity: number; category: string } | null; sugestoes: ConferenceSuggestion[];
}
export interface ConferenceProgress { total: number; Pendente: number; Vinculado: number; Novo: number; Ignorado: number; feitas: number; }
export interface ConferenceListSummary { id: string; name: string; source: string; createdAt: string; progresso: ConferenceProgress; }
export interface ConferenceListFull { id: string; name: string; items: ConferenceItem[]; struck: { page: number; text: string; tick: string; how: string }[]; progresso: ConferenceProgress; }
export const listConferenceLists = (): Promise<ConferenceListSummary[]> => apiFetch('/conference-lists');
export const getConferenceList = (id: string): Promise<ConferenceListFull> => apiFetch(`/conference-lists/${id}`);
export const importConferenceList = (): Promise<{ id: string }> => apiFetch('/conference-lists/import', { method: 'POST', body: JSON.stringify({}) });
export const setConferenceItem = (id: string, ref: number, d: { decision: string; productId?: string | null; confirmedQuantity?: number | null; userNote?: string }): Promise<{ ok: boolean; progresso: ConferenceProgress }> =>
    apiFetch(`/conference-lists/${id}/items/${ref}`, { method: 'PATCH', body: JSON.stringify(d) });

// ── Termo de responsabilidade ────────────────────────────────────────────
export interface TermItem { patrimonyId: string; tagNumber: string; name: string; quantity: number; status: string }
export interface Term {
    id: string; number: string; type: 'responsavel' | 'sala'; holderName: string; items: TermItem[]; declaration: string;
    responsibleId?: string; sectorId?: string; locationId?: string;
    signerName?: string; signature?: string; signedAt?: string; createdAt: string; createdByName?: string;
    closedAt?: string; closedReason?: string; changes?: { entraram: number; sairam: number };
}
export const listTerms = (): Promise<Term[]> => apiFetch('/patrimony-terms');
export const getTerm = (id: string): Promise<Term> => apiFetch(`/patrimony-terms/${id}`);
export const createTerm = (d: Record<string, unknown>): Promise<Term> => apiFetch('/patrimony-terms', { method: 'POST', body: JSON.stringify(d) });
export const signTerm = (id: string, signerName: string, signature: string): Promise<Term> =>
    apiFetch(`/patrimony-terms/${id}/sign`, { method: 'POST', body: JSON.stringify({ signerName, signature }) });
export const closeTerm = (id: string, reason: string): Promise<Term> => apiFetch(`/patrimony-terms/${id}/close`, { method: 'POST', body: JSON.stringify({ reason }) });

// ── Empréstimo de equipamentos ───────────────────────────────────────────
export interface Loan {
    id: string; number: string; patrimonyId: string; tagNumber: string; name: string; borrowerName: string; borrowerContact?: string;
    purpose?: string; lentAt: string; dueAt: string; open: boolean; returnedAt?: string; returnNotes?: string; lentByName?: string; renewals?: unknown[];
}
export const listLoans = (): Promise<Loan[]> => apiFetch('/equipment-loans');
export const createLoans = (d: Record<string, unknown>): Promise<Loan[]> => apiFetch('/equipment-loans', { method: 'POST', body: JSON.stringify(d) });
export const returnLoan = (id: string, notes: string): Promise<Loan> => apiFetch(`/equipment-loans/${id}/return`, { method: 'POST', body: JSON.stringify({ notes }) });
export const renewLoan = (id: string, dueAt: string): Promise<Loan> => apiFetch(`/equipment-loans/${id}/renew`, { method: 'POST', body: JSON.stringify({ dueAt }) });

// ── Validades ────────────────────────────────────────────────────────────
export interface Lot {
    id: string; productId: string; productName: string; unit: string; expiryDate: string; quantity: number; remaining: number;
    days: number; state: 'vencido' | 'vencendo' | 'ok'; lotCode?: string; createdByName?: string;
}
export const listLots = (): Promise<Lot[]> => apiFetch('/product-lots');
export const createLot = (d: Record<string, unknown>): Promise<Lot> => apiFetch('/product-lots', { method: 'POST', body: JSON.stringify(d) });
export const closeLot = (id: string, reason: string): Promise<Lot> => apiFetch(`/product-lots/${id}/close`, { method: 'POST', body: JSON.stringify({ reason }) });

// ---------- Relatórios de serviços ----------
export interface ServiceChecklist { item: string; result: string; note: string }
export interface ServiceItem { date?: string; identification: string; location: string; description: string; service: string; result: string; note: string }
export interface ServicePending { description: string; priority: string; deadline?: string; done?: boolean }
export interface ServicePhoto { image: string; caption: string }
export interface ServicePlan { name: string; w: number; h: number; rooms: { name: string; kind: string; x: number; y: number; w: number; h: number; dx?: number; dy?: number; id?: string; done?: boolean }[]; units: { tag: string; x: number; y: number; done: boolean }[]; }
export interface ServiceReport {
    plans?: ServicePlan[];
    id: string; number: string; type: string; title: string; status: 'Rascunho' | 'Finalizado' | 'Cancelado';
    serviceDate?: string; nextDate?: string; place?: string; follower?: string;
    company?: string; companyDoc?: string; technician?: string; technicianDoc?: string; phone?: string; invoice?: string; certificate?: string;
    cost: number; summary?: string; checklist: ServiceChecklist[]; items: ServiceItem[]; pendings: ServicePending[]; photos: ServicePhoto[];
    signerName?: string; technicianSignature?: string; schoolSignature?: string;
    createdByName?: string; finalizedAt?: string; cancelReason?: string;
}
export const listServiceReports = (): Promise<ServiceReport[]> => apiFetch('/service-reports');
export const getServiceReport = (id: string): Promise<ServiceReport> => apiFetch(`/service-reports/${id}`);
export const saveServiceReport = (id: string | undefined, d: Record<string, unknown>): Promise<ServiceReport> =>
    apiFetch(id ? `/service-reports/${id}` : '/service-reports', { method: id ? 'PUT' : 'POST', body: JSON.stringify(d) });
export const cancelServiceReport = (id: string, reason: string): Promise<any> => apiFetch(`/service-reports/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });

// --- Limite geral de "estoque baixo" (igual em todos os computadores; leitura para qualquer usuário) ---
export interface GeneralSettings { lowStockDefault: number }
export const getSettings = (): Promise<GeneralSettings> => apiFetch('/settings');
export const updateSettings = (patch: Partial<GeneralSettings>): Promise<GeneralSettings> =>
    apiFetch('/settings', { method: 'PUT', body: JSON.stringify(patch) });

// --- Diagnóstico geral (só administrador) ---
export type Severidade = 'critico' | 'alto' | 'medio' | 'baixo';
export interface Diagnostico {
    geradoEm: string; duracaoMs: number; banco: string;
    totais: { produtos: number; usuarios: number; bens: number; fornecedores: number };
    verificacoes: { id: string; area: string; nome: string; ok: boolean }[];
    problemas: { id: string; area: string; nome: string; severidade: Severidade; titulo: string; tela: string; conter: string; corrigir: string; quantidade: number; exemplos: string[] }[];
}
export const getDiagnostics = (): Promise<Diagnostico> => apiFetch('/admin/diagnostico');
