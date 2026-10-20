import React, { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { OrderStatus } from '../types';
import { PERMISSIONS, hasPermission } from '../lib/permissions';
import {
    IconHome, IconClipboard, IconBox, IconChart, IconBuilding, IconSettings, IconCart, IconCheck, IconTag, IconTruck, IconUsers, IconFile, IconMapPin, IconRefresh,
} from './ui/Icons';

export type NavLink = { name: string; view: string; icon?: React.ReactNode; badge?: number };
export type NavGroup = { name: string; icon: React.ReactNode; links: NavLink[] };
export type NavEntry = NavLink | NavGroup;
export const isGroup = (e: NavEntry): e is NavGroup => (e as NavGroup).links !== undefined;

const PERM_POR_VIEW: Record<string, string> = {
    products: PERMISSIONS.PRODUCT_WRITE, entries: PERMISSIONS.ENTRY_WRITE, inventory: PERMISSIONS.INVENTORY_COUNT, labels: PERMISSIONS.LABEL_PRINT,
    suppliers: PERMISSIONS.SUPPLIER_WRITE, sectors: PERMISSIONS.SECTOR_WRITE, reports: PERMISSIONS.REPORT_READ,
    users: PERMISSIONS.USER_MANAGE, settings: PERMISSIONS.BACKUP_MANAGE, audit: PERMISSIONS.BACKUP_MANAGE,
    patrimony: PERMISSIONS.PATRIMONY_WRITE, 'patrimony-fichas': PERMISSIONS.PATRIMONY_WRITE,
    'patrimony-movements': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-sectors': PERMISSIONS.PATRIMONY_WRITE,
    'patrimony-locations': PERMISSIONS.PATRIMONY_WRITE, 'patrimony-responsibles': PERMISSIONS.PATRIMONY_WRITE,
    'new-order': PERMISSIONS.ORDER_CREATE,
};

/**
 * Menu montado pelas PERMISSÕES do usuário (o servidor valida de novo em cada rota).
 * Usado pelo cabeçalho e pela barra inferior do celular (perfil solicitante).
 */
export const useNavigation = () => {
    const { user } = useAuth();
    const { orders } = useData();
    const pode = (p: any) => hasPermission(user as any, p);
    const isAdmin = pode(PERMISSIONS.ORDER_READ_ALL) || pode(PERMISSIONS.PRODUCT_WRITE) || pode(PERMISSIONS.REPORT_READ);
    const pending = useMemo(() => orders.filter((o) => o.status === OrderStatus.Pending).length, [orders]);

    const nav: NavEntry[] = isAdmin
        ? [
            { name: 'Início', view: 'home', icon: <IconHome className="h-4 w-4" /> },
            { name: 'Pedidos', view: 'orders', icon: <IconClipboard className="h-4 w-4" />, badge: pending },
            {
                name: 'Almoxarifado', icon: <IconBox className="h-4 w-4" />, links: [
                    { name: 'Produtos e estoque', view: 'products', icon: <IconBox className="h-4 w-4" /> },
                    { name: 'Entradas (Notas fiscais)', view: 'entries', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Inventário (contagem)', view: 'inventory', icon: <IconCheck className="h-4 w-4" /> },
                    { name: 'Etiquetas', view: 'labels', icon: <IconTag className="h-4 w-4" /> },
                    { name: 'Fornecedores', view: 'suppliers', icon: <IconTruck className="h-4 w-4" /> },
                    { name: 'Setores solicitantes', view: 'sectors', icon: <IconBuilding className="h-4 w-4" /> },
                ],
            },
            {
                name: 'Patrimônio', icon: <IconBuilding className="h-4 w-4" />, links: [
                    { name: 'Bens patrimoniais', view: 'patrimony', icon: <IconBuilding className="h-4 w-4" /> },
                    { name: 'Fichas de setor', view: 'patrimony-fichas', icon: <IconFile className="h-4 w-4" /> },
                    { name: 'Movimentações', view: 'patrimony-movements', icon: <IconRefresh className="h-4 w-4" /> },
                    { name: 'Setores', view: 'patrimony-sectors', icon: <IconBuilding className="h-4 w-4" /> },
                    { name: 'Locais', view: 'patrimony-locations', icon: <IconMapPin className="h-4 w-4" /> },
                    { name: 'Responsáveis', view: 'patrimony-responsibles', icon: <IconUsers className="h-4 w-4" /> },
                ],
            },
            { name: 'Relatórios', view: 'reports', icon: <IconChart className="h-4 w-4" /> },
            {
                name: 'Administração', icon: <IconSettings className="h-4 w-4" />, links: [
                    { name: 'Usuários', view: 'users', icon: <IconUsers className="h-4 w-4" /> },
                    { name: 'Backup e configurações', view: 'settings', icon: <IconSettings className="h-4 w-4" /> },
                    { name: 'Auditoria', view: 'audit', icon: <IconFile className="h-4 w-4" /> },
                ],
            },
        ]
        : [
            { name: 'Início', view: 'home', icon: <IconHome className="h-4 w-4" /> },
            { name: 'Novo pedido', view: 'new-order', icon: <IconCart className="h-4 w-4" /> },
            { name: 'Meus pedidos', view: 'orders', icon: <IconClipboard className="h-4 w-4" />, badge: pending },
            { name: 'Produtos', view: 'products', icon: <IconBox className="h-4 w-4" /> },
        ];

    const permitido = (view?: string) => !view || !PERM_POR_VIEW[view] || pode(PERM_POR_VIEW[view] as any);
    const navVisivel = nav
        .map((e) => (isGroup(e) ? { ...e, links: e.links.filter((l) => permitido(l.view)) } : e))
        .filter((e) => (isGroup(e) ? e.links.length > 0 : permitido(e.view)));

    // Solicitante no celular: poucas telas, então ficam numa barra fixa embaixo (alcance do polegar)
    const bottomNav = isAdmin ? [] : (navVisivel.filter((e) => !isGroup(e)) as NavLink[]);

    return { isAdmin, pending, navVisivel, bottomNav, hasBottomNav: bottomNav.length > 1 };
};
