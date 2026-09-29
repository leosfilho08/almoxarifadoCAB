/**
 * Permissões declarativas.
 *
 * Em vez de espalhar verificações "se for Admin" pelo código, cada rota exige uma
 * PERMISSÃO. Criar um papel novo passa a ser configuração, não alteração de código,
 * e permite a segregação de funções: quem entrega material não precisa ser quem aprova.
 */
const PERMISSIONS = {
    // Pedidos
    ORDER_CREATE: 'order:create',
    ORDER_READ_ALL: 'order:read:all',      // ver pedidos de todos os setores
    ORDER_EDIT_ITEMS: 'order:items:edit',  // alterar itens de pedido pendente
    ORDER_APPROVE: 'order:approve',        // autorizar / negar
    ORDER_DELIVER: 'order:deliver',        // registrar entrega e recebimento
    ORDER_RETURN: 'order:return',          // registrar devolução
    ORDER_DELETE: 'order:delete',
    // Inventário (contagem física)
    INVENTORY_COUNT: 'inventory:count',    // abrir e registrar contagem
    INVENTORY_APPLY: 'inventory:apply',    // aprovar e aplicar o ajuste no estoque
    // Cadastros e estoque
    PRODUCT_WRITE: 'product:write',
    ENTRY_WRITE: 'entry:write',            // notas fiscais / entradas
    SUPPLIER_WRITE: 'supplier:write',
    SECTOR_WRITE: 'sector:write',
    CATEGORY_WRITE: 'category:write',
    PATRIMONY_WRITE: 'patrimony:write',
    LABEL_PRINT: 'label:print',
    // Gestão
    REPORT_READ: 'report:read',
    USER_MANAGE: 'user:manage',
    BACKUP_MANAGE: 'backup:manage',
};

const ALL = Object.values(PERMISSIONS);
const P = PERMISSIONS;

/**
 * Papéis. "Admin" e "Operador" já existiam e continuam iguais;
 * os demais são opcionais e podem ser atribuídos aos poucos.
 */
const ROLE_PERMISSIONS = {
    // Administrador do sistema — tudo
    Admin: ALL,

    // Solicitante (papel antigo "Operador"): pede material e acompanha os próprios pedidos
    Operador: [P.ORDER_CREATE, P.ORDER_EDIT_ITEMS],

    // Almoxarife: cuida do estoque e entrega — NÃO aprova (segregação de funções)
    Almoxarife: [
        P.ORDER_CREATE, P.ORDER_READ_ALL, P.ORDER_EDIT_ITEMS, P.ORDER_DELIVER, P.ORDER_RETURN,
        P.PRODUCT_WRITE, P.ENTRY_WRITE, P.SUPPLIER_WRITE, P.CATEGORY_WRITE, P.SECTOR_WRITE, P.LABEL_PRINT, P.INVENTORY_COUNT,
        P.PATRIMONY_WRITE, P.REPORT_READ,
    ],

    // Aprovador (gestor do setor / gerência): autoriza ou nega, acompanha e vê relatórios
    Aprovador: [P.ORDER_CREATE, P.ORDER_READ_ALL, P.ORDER_APPROVE, P.REPORT_READ, P.INVENTORY_APPLY],

    // Auditor: só leitura
    Auditor: [P.ORDER_READ_ALL, P.REPORT_READ],
};

const ROLES = Object.keys(ROLE_PERMISSIONS);

/** Permissões efetivas de um usuário (papel desconhecido = sem permissão). */
const permissionsOf = (user) => (user && ROLE_PERMISSIONS[user.role]) || [];

/** O usuário tem a permissão? */
const can = (user, permission) => permissionsOf(user).includes(permission);

module.exports = { PERMISSIONS, ROLE_PERMISSIONS, ROLES, permissionsOf, can };
