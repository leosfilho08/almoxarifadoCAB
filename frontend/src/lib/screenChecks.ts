/**
 * Conferência das telas pelo próprio navegador: cada tela precisa (1) carregar o seu código e
 * (2) receber resposta das consultas que usa. Só faz leituras. Não avalia a aparência.
 * O teste diagnostico.test.ts garante que toda tela nova seja incluída aqui.
 */
import { apiFetch } from './api';

interface Tela { view: string; nome: string; carregar: () => Promise<unknown>; consultas: string[] }

const BENS = ['/patrimony', '/patrimony-sectors', '/patrimony-locations', '/patrimony-responsibles'];

export const TELAS: Tela[] = [
    { view: 'home', nome: 'Início', carregar: () => import('../pages/Home'), consultas: ['/products', '/orders', '/notifications'] },
    { view: 'orders', nome: 'Pedidos', carregar: () => import('../pages/Orders'), consultas: ['/orders', '/sectors'] },
    { view: 'new-order', nome: 'Novo pedido', carregar: () => import('../pages/NewOrder'), consultas: ['/products', '/categories', '/sectors', '/settings'] },
    { view: 'request-form', nome: 'Formulário de pedido', carregar: () => import('../pages/RequestForm'), consultas: ['/products', '/sectors'] },
    { view: 'purchase-requests', nome: 'Solicitações de compra', carregar: () => import('../pages/PurchaseRequests'), consultas: ['/purchase-requests'] },
    { view: 'reports', nome: 'Relatórios', carregar: () => import('../pages/Reports'), consultas: ['/reports/indicators?months=3', '/productEntries', '/suppliers', ...BENS] },
    { view: 'products', nome: 'Produtos', carregar: () => import('../pages/Products'), consultas: ['/products', '/categories', '/storage-locations', '/productEntries', '/suppliers'] },
    { view: 'entries', nome: 'Entradas', carregar: () => import('../pages/ProductEntries'), consultas: ['/productEntries', '/suppliers', '/entry-drafts'] },
    { view: 'notas-fiscais', nome: 'Notas fiscais', carregar: () => import('../pages/NotasFiscais'), consultas: ['/fiscal/status', '/fiscal/notas'] },
    { view: 'purchase-orders', nome: 'Pedidos de compra', carregar: () => import('../pages/PurchaseOrders'), consultas: ['/purchase-orders'] },
    { view: 'inventory', nome: 'Inventário', carregar: () => import('../pages/Inventory'), consultas: ['/stock-counts'] },
    { view: 'conference-list', nome: 'Conferência de lista', carregar: () => import('../pages/ConferenceList'), consultas: ['/conference-lists'] },
    { view: 'validity', nome: 'Validades', carregar: () => import('../pages/ProductValidity'), consultas: ['/product-lots'] },
    { view: 'services', nome: 'Relatórios de serviços', carregar: () => import('../pages/ServiceReports'), consultas: ['/service-reports'] },
    { view: 'labels', nome: 'Etiquetas', carregar: () => import('../pages/Labels'), consultas: ['/products', ...BENS] },
    { view: 'suppliers', nome: 'Fornecedores', carregar: () => import('../pages/Suppliers'), consultas: ['/suppliers'] },
    { view: 'sectors', nome: 'Setores', carregar: () => import('../pages/Sectors'), consultas: ['/sectors'] },
    { view: 'patrimony', nome: 'Bens', carregar: () => import('../pages/Patrimonies'), consultas: BENS },
    { view: 'patrimony-fichas', nome: 'Fichas patrimoniais', carregar: () => import('../pages/PatrimonyFichas'), consultas: BENS },
    { view: 'patrimony-movements', nome: 'Movimentações', carregar: () => import('../pages/PatrimonyMovements'), consultas: ['/patrimony-movements'] },
    { view: 'my-assets', nome: 'Meus bens', carregar: () => import('../pages/MyAssets'), consultas: ['/patrimony/mine'] },
    { view: 'patrimony-maintenance', nome: 'Manutenção', carregar: () => import('../pages/PatrimonyMaintenance'), consultas: ['/patrimony-maintenance'] },
    { view: 'patrimony-terms', nome: 'Termos', carregar: () => import('../pages/PatrimonyTerms'), consultas: ['/patrimony-terms'] },
    { view: 'patrimony-loans', nome: 'Empréstimos', carregar: () => import('../pages/EquipmentLoans'), consultas: ['/equipment-loans'] },
    { view: 'patrimony-inventory', nome: 'Conferência por sala', carregar: () => import('../pages/PatrimonyInventory'), consultas: ['/patrimony-inventories'] },
    { view: 'patrimony-sectors', nome: 'Setores de patrimônio', carregar: () => import('../pages/PatrimonySectors'), consultas: ['/patrimony-sectors'] },
    { view: 'patrimony-locations', nome: 'Locais', carregar: () => import('../pages/PatrimonyLocations'), consultas: ['/patrimony-locations'] },
    { view: 'patrimony-responsibles', nome: 'Responsáveis', carregar: () => import('../pages/PatrimonyResponsibles'), consultas: ['/patrimony-responsibles'] },
    { view: 'users', nome: 'Usuários', carregar: () => import('../pages/Users'), consultas: ['/users'] },
    { view: 'settings', nome: 'Backup e configurações', carregar: () => import('../pages/Settings'), consultas: ['/admin/settings', '/admin/backup-status', '/admin/data-status', '/admin/db-status', '/admin/email-status'] },
    { view: 'audit', nome: 'Auditoria', carregar: () => import('../pages/AuditLog'), consultas: ['/admin/audit?limit=1'] },
    { view: 'diagnostics', nome: 'Diagnóstico', carregar: () => import('../pages/Diagnostics'), consultas: [] },
];

export interface ResultadoTela { view: string; nome: string; ok: boolean; erro?: string }

/** Cada consulta é feita uma vez só, mesmo que várias telas a usem. */
export const conferirTelas = async (aoAvancar?: (feitas: number) => void): Promise<ResultadoTela[]> => {
    const feitas = new Map<string, Promise<string | null>>();
    const consultar = (url: string) => {
        if (!feitas.has(url)) feitas.set(url, apiFetch(url).then(() => null, (e: any) => `${url}: ${e?.message || 'sem resposta'}`));
        return feitas.get(url)!;
    };
    const resultados: ResultadoTela[] = [];
    for (const tela of TELAS) {
        const codigo = await tela.carregar().then(() => null, () => 'o código da tela não carregou');
        const falhas = [codigo, ...(await Promise.all(tela.consultas.map(consultar)))].filter(Boolean);
        resultados.push({ view: tela.view, nome: tela.nome, ok: !falhas.length, ...(falhas.length ? { erro: falhas.join(' · ') } : {}) });
        aoAvancar?.(resultados.length);
    }
    return resultados;
};
