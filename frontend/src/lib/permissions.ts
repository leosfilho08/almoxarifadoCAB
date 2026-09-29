/** Permissões — espelho de backend/config/permissions.js (o servidor continua sendo a autoridade). */
export const PERMISSIONS = {
    ORDER_CREATE: 'order:create',
    ORDER_READ_ALL: 'order:read:all',
    ORDER_EDIT_ITEMS: 'order:items:edit',
    ORDER_APPROVE: 'order:approve',
    ORDER_DELIVER: 'order:deliver',
    ORDER_RETURN: 'order:return',
    ORDER_DELETE: 'order:delete',
    INVENTORY_COUNT: 'inventory:count',
    INVENTORY_APPLY: 'inventory:apply',
    PRODUCT_WRITE: 'product:write',
    ENTRY_WRITE: 'entry:write',
    SUPPLIER_WRITE: 'supplier:write',
    SECTOR_WRITE: 'sector:write',
    CATEGORY_WRITE: 'category:write',
    PATRIMONY_WRITE: 'patrimony:write',
    LABEL_PRINT: 'label:print',
    REPORT_READ: 'report:read',
    USER_MANAGE: 'user:manage',
    BACKUP_MANAGE: 'backup:manage',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

/** Papéis conhecidos e o que cada um faz (usado nas telas de usuários). */
export const ROLE_INFO: Record<string, { label: string; description: string }> = {
    Admin: { label: 'Administrador', description: 'Acesso total ao sistema' },
    Operador: { label: 'Solicitante', description: 'Faz pedidos e acompanha os próprios' },
    Almoxarife: { label: 'Almoxarife', description: 'Estoque, entradas, etiquetas e patrimônio — não aprova pedidos' },
    Aprovador: { label: 'Aprovador', description: 'Autoriza ou nega pedidos e vê relatórios' },
    Auditor: { label: 'Auditor', description: 'Somente leitura de pedidos e relatórios' },
};

/** O usuário logado tem a permissão? (o backend recusa de novo, isto é só para a interface) */
export const hasPermission = (user: { permissions?: string[]; role?: string } | null | undefined, permission: Permission) =>
    !!user?.permissions?.includes(permission);
