/**
 * Diagnóstico da aplicação: confere cadastros, estoque, patrimônio, usuários e configuração.
 * SÓ LÊ o banco e o disco — não corrige nem apaga nada. Cada problema vem com o plano de contenção:
 *   conter   → o que fazer agora para o problema não crescer
 *   corrigir → como resolver de vez
 */
const fs = require('fs');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const DIA = 24 * 60 * 60 * 1000;
const ORDEM = { critico: 0, alto: 1, medio: 2, baixo: 3 };
const MAX_EXEMPLOS = 8;

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const repetidos = (lista, chave) => {
    const grupos = new Map();
    for (const item of lista) {
        const k = chave(item);
        if (k) grupos.set(k, [...(grupos.get(k) || []), item]);
    }
    return [...grupos.values()].filter((g) => g.length > 1);
};
const idsDe = async (Model) => new Set((await Model.find().select('_id').lean()).map((d) => String(d._id)));
const orfao = (ref, validos) => ref && !validos.has(String(ref));

/** Dentro do contêiner, a pasta de dados precisa ser um volume; senão some a cada publicação. */
const dadosSemVolume = (pasta, montagens) => {
    const pontos = montagens.split('\n').map((l) => l.split(' ')[1]).filter((p) => p && p !== '/');
    return !pontos.some((p) => pasta === p || pasta.startsWith(`${p}/`));
};

/* ── Cada verificação devolve null/[] (tudo certo) ou os itens com problema ───────── */
const VERIFICACOES = [];
const verificar = (area, id, o) => VERIFICACOES.push({ area, id, ...o });

// ── Usuários ────────────────────────────────────────────────────────────────
verificar('Usuários', 'senha-padrao', {
    nome: 'Senhas padrão ou óbvias', severidade: 'critico', tela: 'users',
    titulo: 'Usuários com senha padrão ou óbvia',
    conter: 'Redefina agora a senha desses usuários (Administração → Usuários) ou exclua os que não são usados.',
    corrigir: 'Dê a cada pessoa o próprio usuário, com senha de 8 ou mais caracteres, letras e números.',
    async rodar({ d }) {
        const ruins = [];
        for (const u of d.usuarios) {
            for (const senha of new Set(['admin', '123', '123456', 'mudar123', u.username])) {
                if (u.password && await bcrypt.compare(senha, u.password)) { ruins.push(`${u.name} (${u.username})`); break; }
            }
        }
        return ruins;
    },
});
verificar('Usuários', 'sem-admin', {
    nome: 'Administradores', severidade: 'medio', tela: 'users',
    titulo: 'Há menos de dois administradores',
    conter: 'Guarde a senha do administrador atual em local seguro.',
    corrigir: 'Cadastre um segundo administrador para o colégio não ficar sem acesso.',
    async rodar({ d }) { const a = d.usuarios.filter((u) => u.role === 'Admin'); return a.length < 2 ? a.map((u) => u.name) : []; },
});
verificar('Usuários', 'troca-pendente', {
    nome: 'Trocas de senha pendentes', severidade: 'baixo', tela: 'users',
    titulo: 'Usuários que ainda não trocaram a senha provisória',
    conter: 'Peça que entrem no sistema e troquem a senha.',
    corrigir: 'Exclua os acessos que não serão usados.',
    async rodar({ d }) { return d.usuarios.filter((u) => u.mustChangePassword).map((u) => u.name); },
});

// ── Produtos e estoque ──────────────────────────────────────────────────────
verificar('Produtos', 'estoque-negativo', {
    nome: 'Saldos negativos', severidade: 'critico', tela: 'products',
    titulo: 'Produtos com saldo negativo',
    conter: 'Não autorize novos pedidos desses itens até conferir a prateleira.',
    corrigir: 'Faça um inventário desses itens (tela Inventário) e aplique o ajuste.',
    async rodar({ d }) { return d.produtos.filter((p) => p.quantity < 0 || p.looseQuantity < 0).map((p) => p.name); },
});
verificar('Produtos', 'reserva-divergente', {
    nome: 'Reservas de estoque', severidade: 'alto', tela: 'orders',
    titulo: 'Reserva do estoque não bate com os pedidos autorizados',
    conter: 'Entregue ou cancele os pedidos autorizados antes de liberar mais material desses itens.',
    corrigir: 'Confira os pedidos autorizados do produto; se não houver nenhum, restaure um backup anterior ou acione o suporte para zerar a reserva.',
    async rodar({ d }) {
        const { unidadesDosItens } = require('./reservation');
        const esperado = new Map();
        for (const o of d.pedidos) {
            if (o.status !== 'Autorizado' || o.stockMode !== 'reserva' || o.stockReleasedAt || o.isActive === false) continue;
            for (const i of o.items || []) {
                const p = d.produtoPorId.get(String(i.productId));
                if (p) esperado.set(String(p._id), (esperado.get(String(p._id)) || 0) + unidadesDosItens(p, [i]));
            }
        }
        return d.produtos.filter((p) => (p.reservedUnits || 0) !== (esperado.get(String(p._id)) || 0))
            .map((p) => `${p.name}: reservado ${p.reservedUnits || 0}, pedidos somam ${esperado.get(String(p._id)) || 0}`);
    },
});
verificar('Produtos', 'sem-categoria', {
    nome: 'Categorias dos produtos', severidade: 'alto', tela: 'products',
    titulo: 'Produtos sem categoria válida',
    conter: 'Evite dar entrada nesses itens até corrigir o cadastro.',
    corrigir: 'Edite cada produto e escolha uma categoria existente.',
    async rodar({ d }) { return d.produtos.filter((p) => !p.category || orfao(p.category, d.categorias)).map((p) => p.name); },
});
verificar('Produtos', 'duplicados', {
    nome: 'Nomes repetidos', severidade: 'medio', tela: 'products',
    titulo: 'Produtos cadastrados mais de uma vez com o mesmo nome',
    conter: 'Antes de cadastrar um item novo, busque pelo nome.',
    corrigir: 'Na tela Produtos, use a ferramenta de duplicados para mesclar os cadastros.',
    async rodar({ d }) { return repetidos(d.produtos.filter((p) => p.isActive !== false), (p) => normalizar(p.name)).map((g) => `${g[0].name} (${g.length}×)`); },
});
verificar('Produtos', 'estoque-baixo', {
    nome: 'Ponto de reposição', severidade: 'medio', tela: 'products',
    titulo: 'Produtos no ponto de reposição ou sem estoque',
    conter: 'Priorize os itens sem saldo e avise os setores que dependem deles.',
    corrigir: 'Abra solicitações de compra ou gere a lista de compras.',
    async rodar({ d }) {
        return d.produtos.filter((p) => p.isActive !== false && p.quantity <= (p.reorderPoint ?? d.config.estoqueBaixoGeral))
            .sort((a, b) => a.quantity - b.quantity).map((p) => `${p.name}: ${p.quantity} ${p.unit || ''}`.trim());
    },
});
verificar('Produtos', 'sem-preco', {
    nome: 'Preços', severidade: 'baixo', tela: 'products',
    titulo: 'Produtos sem preço',
    conter: 'Considere que o valor do estoque nos relatórios está abaixo do real.',
    corrigir: 'Informe o preço no cadastro ou registre a nota de entrada.',
    async rodar({ d }) { return d.produtos.filter((p) => p.isActive !== false && !p.price).map((p) => p.name); },
});
verificar('Produtos', 'validade-vencida', {
    nome: 'Validade dos lotes', severidade: 'alto', tela: 'validity',
    titulo: 'Lotes vencidos ainda no controle',
    conter: 'Separe os itens vencidos da prateleira para não serem entregues.',
    corrigir: 'Descarte e dê baixa do lote na tela Validades.',
    async rodar({ d }) {
        const { distribuir } = require('./validade');
        const estoque = new Map(d.produtos.map((p) => [String(p._id), p.quantity]));
        return distribuir(d.lotes, estoque).filter((l) => !l.closedAt && l.state === 'vencido' && l.remaining > 0)
            .map((l) => d.produtoPorId.get(String(l.productId))?.name || 'Produto removido');
    },
});

// ── Pedidos e compras ───────────────────────────────────────────────────────
verificar('Pedidos e compras', 'pedido-orfao', {
    nome: 'Itens e setores dos pedidos', severidade: 'alto', tela: 'orders',
    titulo: 'Pedidos em aberto com produto ou setor que não existe mais',
    conter: 'Não autorize esses pedidos.',
    corrigir: 'Cancele o pedido e peça que o setor faça um novo.',
    async rodar({ d }) {
        return d.pedidos.filter((o) => o.status === 'Pendente' && o.isActive !== false
            && (orfao(o.sectorId, d.setores) || (o.items || []).some((i) => !d.produtoPorId.has(String(i.productId)))))
            .map((o) => `Pedido nº ${o.number || String(o._id).slice(-6)}`);
    },
});
verificar('Pedidos e compras', 'pedido-parado', {
    nome: 'Pedidos esperando', severidade: 'medio', tela: 'orders',
    titulo: 'Pedidos pendentes há mais de 7 dias',
    conter: 'Avise o responsável pela autorização e o setor solicitante.',
    corrigir: 'Autorize ou negue cada pedido e combine um prazo de resposta.',
    async rodar({ d }) {
        return d.pedidos.filter((o) => o.status === 'Pendente' && o.isActive !== false && Date.now() - new Date(o.createdAt) > 7 * DIA)
            .map((o) => `Pedido nº ${o.number || String(o._id).slice(-6)}`);
    },
});
verificar('Pedidos e compras', 'compra-parada', {
    nome: 'Solicitações de compra', severidade: 'medio', tela: 'purchase-requests',
    titulo: 'Solicitações de compra paradas há mais de 15 dias',
    conter: 'Informe ao solicitante a situação atual.',
    corrigir: 'Aprove, recuse ou atualize cada solicitação.',
    async rodar({ d }) { return d.compras.filter((c) => Date.now() - new Date(c.updatedAt) > 15 * DIA).map((c) => `${c.number} · ${c.name} (${c.status})`); },
});

// ── Cadastros de apoio ──────────────────────────────────────────────────────
verificar('Fornecedores', 'cnpj-repetido', {
    nome: 'CNPJ repetido', severidade: 'medio', tela: 'suppliers',
    titulo: 'Fornecedores com o mesmo CNPJ',
    conter: 'Use sempre o mesmo cadastro nas próximas entradas.',
    corrigir: 'Mantenha um cadastro e exclua os demais.',
    async rodar({ d }) { return repetidos(d.fornecedores, (f) => String(f.cnpj || '').replace(/\D/g, '')).map((g) => g.map((f) => f.name).join(' / ')); },
});
verificar('Fornecedores', 'sem-endereco', {
    nome: 'Endereços', severidade: 'baixo', tela: 'suppliers',
    titulo: 'Fornecedores sem endereço (ficam fora do roteiro de compras)',
    conter: 'Informe o endereço manualmente antes de sair para comprar.',
    corrigir: 'Na tela Fornecedores, use a busca de endereços ou importe o XML da nota.',
    async rodar({ d }) { return d.fornecedores.filter((f) => f.isActive !== false && !f.address).map((f) => f.name); },
});

// ── Patrimônio ──────────────────────────────────────────────────────────────
const bens = (d) => d.bens.filter((b) => b.isActive !== false && b.status !== 'Baixado');
const rotulo = (b) => `${b.tagNumber} · ${b.name}`;
verificar('Patrimônio', 'bem-vinculo', {
    nome: 'Setor, local e responsável', severidade: 'alto', tela: 'patrimony',
    titulo: 'Bens ligados a setor, local ou responsável que não existe mais',
    conter: 'Não emita ficha nem termo desses bens até corrigir.',
    corrigir: 'Edite o bem e selecione setor, local e responsável válidos.',
    async rodar({ d }) { return bens(d).filter((b) => !b.sector || orfao(b.sector, d.setoresPat) || orfao(b.location, d.locais) || orfao(b.responsible, d.responsaveis)).map(rotulo); },
});
verificar('Patrimônio', 'bem-tombo', {
    nome: 'Tombamentos', severidade: 'alto', tela: 'patrimony',
    titulo: 'Tombamentos repetidos (escritos de formas diferentes)',
    conter: 'Não imprima etiquetas desses números.',
    corrigir: 'Confira o bem físico e corrija o número de um dos cadastros.',
    async rodar({ d }) { return repetidos(bens(d), (b) => normalizar(b.tagNumber).replace(/[^a-z0-9]/g, '').replace(/^0+/, '')).map((g) => g.map(rotulo).join(' / ')); },
});
verificar('Patrimônio', 'bem-incompleto', {
    nome: 'Local e responsável informados', severidade: 'medio', tela: 'patrimony',
    titulo: 'Bens sem local ou sem responsável',
    conter: 'Defina um responsável provisório pelo setor.',
    corrigir: 'Complete o cadastro durante a conferência por sala.',
    async rodar({ d }) { return bens(d).filter((b) => !b.location || !b.responsible).map(rotulo); },
});
verificar('Patrimônio', 'bem-sem-valor', {
    nome: 'Valor dos bens', severidade: 'baixo', tela: 'patrimony',
    titulo: 'Bens sem valor informado',
    conter: 'Considere que o total patrimonial está abaixo do real.',
    corrigir: 'Informe o valor pela nota fiscal ou por avaliação.',
    async rodar({ d }) { return bens(d).filter((b) => !b.value).map(rotulo); },
});
verificar('Patrimônio', 'emprestimo-atrasado', {
    nome: 'Empréstimos', severidade: 'alto', tela: 'patrimony-loans',
    titulo: 'Empréstimos com devolução atrasada',
    conter: 'Cobre a devolução e não empreste outro equipamento à mesma pessoa.',
    corrigir: 'Registre a devolução ou renove o prazo com nova data.',
    async rodar({ d }) {
        const { diasDeAtraso } = require('./emprestimos');
        return d.emprestimos.filter((e) => diasDeAtraso(e) > 0).map((e) => `${e.number} · ${e.name} com ${e.borrowerName} (${diasDeAtraso(e)} dia(s))`);
    },
});
verificar('Patrimônio', 'manutencao-atrasada', {
    nome: 'Manutenções', severidade: 'medio', tela: 'patrimony-maintenance',
    titulo: 'Manutenções abertas fora do prazo ou há mais de 30 dias',
    conter: 'Cobre o prestador e avise o setor sobre o equipamento.',
    corrigir: 'Atualize o andamento e conclua os chamados resolvidos.',
    async rodar({ d }) {
        return d.manutencoes.filter((m) => (m.expectedDate && new Date(m.expectedDate) < Date.now() - DIA) || Date.now() - new Date(m.createdAt) > 30 * DIA)
            .map((m) => `${m.tagNumber} · ${m.bemName}`);
    },
});
verificar('Patrimônio', 'movimentacao-pendente', {
    nome: 'Movimentações', severidade: 'baixo', tela: 'patrimony-movements',
    titulo: 'Movimentações de bens esperando autorização há mais de 7 dias',
    conter: 'Mantenha o bem no local de origem até a decisão.',
    corrigir: 'Autorize ou negue na tela Movimentações.',
    async rodar({ d }) { return d.movimentacoes.filter((m) => Date.now() - new Date(m.createdAt) > 7 * DIA).map((m) => d.bemPorId.get(String(m.patrimonyId))?.name || 'Bem removido'); },
});

// ── Configuração e segurança do servidor ────────────────────────────────────
const falha = (cond, texto) => (cond ? [texto] : []);
verificar('Configurações', 'volume', {
    nome: 'Pasta de dados persistente', severidade: 'critico', tela: 'settings',
    titulo: 'Pasta de dados fora de um volume: fotos e backups somem na próxima publicação',
    conter: 'Antes de publicar de novo, baixe um backup em Backup e configurações.',
    corrigir: 'No provedor, crie um volume persistente montado em /dados.',
    async rodar() {
        if (!fs.existsSync('/.dockerenv')) return [];
        const { DATA_DIR } = require('../config/dataDir');
        return falha(dadosSemVolume(DATA_DIR, fs.readFileSync('/proc/mounts', 'utf8')), DATA_DIR);
    },
});
verificar('Configurações', 'backup', {
    nome: 'Backup automático', severidade: 'critico', tela: 'settings',
    titulo: 'Sem backup verificado recente',
    conter: 'Faça um backup agora e guarde uma cópia fora do servidor.',
    corrigir: 'Mantenha BACKUP_AUTO ligado e confira a tela de Backup toda semana.',
    async rodar() {
        const s = require('./autoBackup').situacao();
        if (!s.ativo) return ['Backup automático desligado (BACKUP_AUTO=false)'];
        return falha(s.atrasado, s.ultimoOk ? `Último backup verificado em ${new Date(s.ultimoOk.quando).toLocaleString('pt-BR', { timeZone: 'America/Recife' })}` : 'Nenhum backup verificado ainda');
    },
});
verificar('Configurações', 'jwt', {
    nome: 'Chave de segurança do login', severidade: 'critico', tela: 'settings',
    titulo: 'JWT_SECRET fraco ou padrão',
    conter: 'Restrinja o acesso ao sistema à rede do colégio até corrigir.',
    corrigir: 'Defina JWT_SECRET com 64 caracteres aleatórios e reinicie.',
    async rodar() { return falha(require('../config/ensureSecret').fraco(process.env.JWT_SECRET || ''), 'Chave fraca'); },
});
verificar('Configurações', 'public-url', {
    nome: 'Endereço dos QR Codes', severidade: 'medio', tela: 'settings',
    titulo: 'PUBLIC_URL não definida: QR Codes podem apontar para um endereço errado',
    conter: 'Não imprima etiquetas nem cartazes com QR Code até definir.',
    corrigir: 'Defina PUBLIC_URL com o endereço usado para abrir o sistema.',
    async rodar() { return falha(!process.env.PUBLIC_URL, 'Variável PUBLIC_URL vazia'); },
});
verificar('Configurações', 'email', {
    nome: 'Envio de e-mail', severidade: 'baixo', tela: 'settings',
    titulo: 'E-mail não configurado: avisos e resumo mensal não são enviados',
    conter: 'Avise os solicitantes por outro meio.',
    corrigir: 'Defina SMTP_HOST, SMTP_USER e SMTP_PASS e envie um e-mail de teste.',
    async rodar() { return falha(!process.env.SMTP_HOST, 'SMTP_HOST vazio'); },
});
verificar('Configurações', 'fotos', {
    nome: 'Arquivos de fotos', severidade: 'medio', tela: 'settings',
    titulo: 'Fotos cadastradas que não estão no disco',
    conter: 'Não apague pastas antigas do sistema nem os backups.',
    corrigir: 'Em Backup e configurações, use a recuperação de fotos.',
    async rodar() { const f = await require('./photoRecovery').fotosFaltando(); return falha(f.faltando.length, `${f.faltando.length} arquivo(s) ausente(s)`); },
});
verificar('Configurações', 'disco', {
    nome: 'Espaço em disco', severidade: 'alto', tela: 'settings',
    titulo: 'Pouco espaço livre no servidor',
    conter: 'Copie os backups antigos para outro local.',
    corrigir: 'Aumente o disco ou o volume, ou reduza BACKUP_KEEP_DAYS.',
    async rodar() {
        if (!fs.statfsSync) return [];
        const s = fs.statfsSync(require('../config/dataDir').DATA_DIR);
        const livreMB = Math.floor((s.bavail * s.bsize) / 1048576);
        return falha(livreMB < 500, `${livreMB} MB livres`);
    },
});

/** Lê uma vez tudo o que as verificações usam. */
const carregarDados = async () => {
    const m = (nome) => require(`../models/${nome}`);
    const lean = (Model, filtro = {}, campos = '') => Model.find(filtro).select(campos).lean();
    const [usuarios, produtos, categorias, pedidos, setores, lotes, compras, fornecedores, bensTodos, setoresPat, locais, responsaveis, emprestimos, manutencoes, movimentacoes, config] = await Promise.all([
        lean(m('User'), {}, '+password'), lean(m('Product')), idsDe(m('Category')),
        lean(m('Order'), { status: { $in: ['Pendente', 'Autorizado'] } }, '-receipt'), idsDe(m('Sector')),
        lean(m('ProductLot'), { closedAt: null }),
        lean(m('PurchaseRequest'), { status: { $in: ['Pendente', 'Aprovada', 'Comprada', 'Chegou'] } }),
        lean(m('Supplier')), lean(m('Patrimony')), idsDe(m('PatrimonySector')), idsDe(m('PatrimonyLocation')), idsDe(m('PatrimonyResponsible')),
        lean(m('EquipmentLoan'), { open: true }, '-signature'),
        lean(m('PatrimonyMaintenance'), { status: { $in: m('PatrimonyMaintenance').ABERTOS } }),
        lean(m('PatrimonyMovement'), { status: 'Pendente' }),
        require('./settings').lerConfiguracoes(),
    ]);
    return {
        usuarios, produtos, categorias, pedidos, setores, lotes, compras, fornecedores, setoresPat, locais, responsaveis,
        bens: bensTodos, emprestimos, manutencoes, movimentacoes, config,
        produtoPorId: new Map(produtos.map((p) => [String(p._id), p])),
        bemPorId: new Map(bensTodos.map((b) => [String(b._id), b])),
    };
};

/** Roda todas as verificações. Uma que falhe não derruba as outras. */
const diagnosticar = async () => {
    const inicio = Date.now();
    const d = await carregarDados();
    const verificacoes = [];
    const problemas = [];
    for (const v of VERIFICACOES) {
        const base = { id: v.id, area: v.area, nome: v.nome };
        try {
            const itens = await v.rodar({ d });
            verificacoes.push({ ...base, ok: itens.length === 0 });
            if (itens.length) {
                problemas.push({
                    ...base, severidade: v.severidade, titulo: v.titulo, tela: v.tela,
                    conter: v.conter, corrigir: v.corrigir, quantidade: itens.length, exemplos: itens.slice(0, MAX_EXEMPLOS),
                });
            }
        } catch (e) {
            require('./logger').error(`Diagnóstico (${v.id}): ${e.message}`);
            verificacoes.push({ ...base, ok: false });
            problemas.push({
                ...base, severidade: 'alto', titulo: `Não foi possível verificar: ${v.nome}`, tela: 'settings', quantidade: 1, exemplos: [],
                conter: 'Não considere este item como aprovado.', corrigir: 'Veja os registros do servidor e rode o diagnóstico novamente.',
            });
        }
    }
    problemas.sort((a, b) => ORDEM[a.severidade] - ORDEM[b.severidade]);
    return {
        geradoEm: new Date().toISOString(), duracaoMs: Date.now() - inicio,
        banco: mongoose.connection.readyState === 1 ? mongoose.connection.name : 'desconectado',
        totais: { produtos: d.produtos.length, usuarios: d.usuarios.length, bens: d.bens.length, fornecedores: d.fornecedores.length },
        verificacoes, problemas,
    };
};

module.exports = { diagnosticar, dadosSemVolume, VERIFICACOES };
