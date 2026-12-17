/**
 * APELIDOS DE PRODUTOS: como as pessoas chamam o material no dia a dia ("pano de chão" para
 * "saco alvejado"). O apelido entra em todas as buscas. Sugestões vêm de três fontes:
 *  1) dicionário embutido de materiais de escola (limpeza, papelaria, pedagógico);
 *  2) dicionário aprendido (grupos salvos quando alguém digita apelidos num produto);
 *  3) produtos parecidos que já têm apelidos.
 */
const { normalize, preparar, similaridade, palavras } = require('./similar');

/** Grupos de nomes equivalentes. Cada termo vale para os demais do mesmo grupo. */
const DICIONARIO = [
    // limpeza
    ['saco alvejado', 'pano de chão', 'pano de piso', 'saco de chão'],
    ['flanela', 'pano de pó', 'pano de limpeza'],
    ['água sanitária', 'cândida', 'hipoclorito'],
    ['desinfetante', 'pinho'],
    ['detergente', 'lava-louças'],
    ['esponja de aço', 'palha de aço', 'lã de aço', 'bombril'],
    ['esponja de louça', 'esponja dupla face', 'bucha de cozinha'],
    ['papel higiênico', 'papel toalete'],
    ['papel toalha', 'papel interfolhado', 'toalha de papel'],
    ['saco de lixo', 'sacola de lixo', 'saco plástico para lixo'],
    ['rodo', 'puxa água'],
    ['luva de borracha', 'luva de limpeza', 'luva multiuso'],
    ['sabonete líquido', 'sabão líquido'],
    ['álcool em gel', 'álcool gel', 'gel antisséptico'],
    ['álcool 70', 'álcool etílico', 'álcool líquido'],
    ['limpador multiuso', 'multiuso', 'limpa tudo'],
    ['limpa vidros', 'limpador de vidros'],
    ['copo descartável', 'copinho', 'copo plástico'],
    ['guardanapo', 'papel guardanapo'],
    // papelaria e escritório
    ['papel a4', 'papel sulfite', 'sulfite', 'folha sulfite', 'resma'],
    ['grampeador', 'grampeadeira'],
    ['clipe', 'clips', 'prendedor de papel'],
    ['fita adesiva', 'durex', 'fita transparente'],
    ['fita crepe', 'fita de papel', 'fita de mascarar'],
    ['fita dupla face', 'durex dupla face'],
    ['cola branca', 'cola escolar', 'cola líquida'],
    ['cola bastão', 'bastão de cola'],
    ['marcador permanente', 'pincel atômico', 'caneta permanente'],
    ['marcador para quadro branco', 'pincel para quadro branco', 'pincel de quadro', 'caneta para quadro branco'],
    ['marca texto', 'marcador de texto', 'marcador fluorescente', 'grifa texto'],
    ['canetinha', 'caneta hidrográfica', 'hidrocor', 'hidrográfica'],
    ['lápis de cor', 'lápis colorido'],
    ['giz de cera', 'lápis de cera'],
    ['apagador de quadro', 'apagador', 'limpador de quadro'],
    ['apontador', 'apara lápis'],
    ['pasta suspensa', 'pasta pendular'],
    ['estilete', 'cortador', 'cortador de papel'],
    ['elástico de dinheiro', 'atilho', 'elástico amarelo'],
    ['bloco adesivo', 'post-it', 'recado adesivo', 'notas adesivas'],
    ['caixa arquivo', 'arquivo morto', 'caixa de arquivo morto'],
    ['papel pardo', 'papel kraft'],
    ['pen drive', 'pendrive', 'memória usb'],
    ['filtro de linha', 'régua de energia', 'régua de tomadas'],
    ['pilha aa', 'pilha pequena'],
    ['pilha aaa', 'pilha palito'],
    // pedagógico
    ['tinta guache', 'guache'],
    ['massa de modelar', 'massinha', 'plastilina'],
    ['papel crepom', 'crepom', 'papel crepe'],
    ['eva', 'folha de eva', 'borracha eva'],
    ['tnt', 'tecido não tecido'],
];

const MAX_APELIDOS = 12;
const MAX_TAMANHO = 40;

/** Texto sem acento, minúsculo, só letras/números e espaço simples. */
const base = (s) => normalize(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** Chave de comparação: tira "s" final das palavras (sacos alvejados = saco alvejado). */
const chave = (s) => base(s).split(' ').filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)).join(' ');
const contem = (texto, termo) => !!termo && ` ${texto} `.includes(` ${termo} `);

/** Limpa a lista digitada: tira vazios/repetidos, o que for igual ao nome, e limita tamanho e quantidade. */
const limparApelidos = (lista, nome = '') => {
    const vistos = new Set([chave(nome)]);
    const saida = [];
    for (const bruto of Array.isArray(lista) ? lista : []) {
        const a = String(bruto ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TAMANHO).trim();
        const k = chave(a);
        if (!k || vistos.has(k)) continue;
        vistos.add(k); saida.push(a);
        if (saida.length >= MAX_APELIDOS) break;
    }
    return saida;
};

/** Uma sugestão por termo (ignora o que o nome já diz ou o que já foi escolhido). */
const montar = (nome, ja, brutas) => {
    const kNome = chave(nome);
    const tem = new Set((ja || []).map(chave));
    const saida = []; const vistos = new Set();
    for (const { alias, origem } of brutas) {
        const k = chave(alias);
        if (!k || vistos.has(k) || tem.has(k) || contem(kNome, k) || k === kNome) continue;
        vistos.add(k); saida.push({ alias, origem });
    }
    return saida.slice(0, 6);
};

/** Termos de um grupo que "casam" com o nome do produto. */
const grupoCasa = (termos, nome) => {
    const kNome = chave(nome);
    const palavrasNome = kNome.split(' ').length;
    return termos.some((t) => {
        const k = chave(t);
        if (!k) return false;
        if (contem(kNome, k)) return true;                       // o nome menciona o termo
        return palavrasNome >= 2 && k.split(' ').length > palavrasNome && contem(k, kNome); // o termo (nome completo de outro produto) contém este nome
    });
};

/** Mesmo item em outra medida/marca? ("Rodo de espuma 40cm" ~ "Rodo de espuma 60cm"): mesmas palavras, números à parte. */
const semNumeros = (s) => new Set(palavras(s).filter((w) => !/\d/.test(w)));
const parecido = (a, b, prepA = preparar(a), prepB = preparar(b)) => {
    if (chave(a) === chave(b)) return true;
    const A = semNumeros(a); const B = semNumeros(b);
    if (A.size >= 2 && A.size === B.size && [...A].every((w) => B.has(w))) return true;
    return similaridade(prepA, prepB) >= 0.75;
};

/** Contexto lido do banco uma vez só (serve para sugerir para muitos itens). */
const carregarContexto = async () => {
    const AliasGroup = require('../models/AliasGroup');
    const Product = require('../models/Product');
    const [grupos, produtos] = await Promise.all([
        AliasGroup.find({}).select('terms names').lean(),
        Product.find({ isActive: { $ne: false }, 'aliases.0': { $exists: true } }).select('name aliases').lean().catch(() => []),
    ]);
    return { grupos, comApelido: (produtos || []).map((p) => ({ nome: p.name, apelidos: p.aliases || [], prep: preparar(p.name) })) };
};

/** Sugestões de apelido para um nome. `ja` = apelidos já escolhidos. */
const sugerir = (nome, ctx = { grupos: [], comApelido: [] }, ja = []) => {
    const brutas = [];
    for (const g of DICIONARIO) if (grupoCasa(g, nome)) g.forEach((t) => brutas.push({ alias: t, origem: 'dicionário' }));
    const prep = preparar(nome);
    for (const g of ctx.grupos || []) {
        const casa = grupoCasa(g.terms || [], nome) || (g.names || []).some((n) => parecido(nome, n, prep));
        if (casa) (g.terms || []).forEach((t) => brutas.push({ alias: t, origem: 'aprendido' }));
    }
    for (const p of ctx.comApelido || []) {
        if (chave(p.nome) === chave(nome)) continue;
        if (parecido(nome, p.nome, prep, p.prep)) p.apelidos.forEach((t) => brutas.push({ alias: t, origem: 'produto parecido' }));
    }
    return montar(nome, ja, brutas);
};

/**
 * Guarda no dicionário aprendido o que o usuário digitou. Grupos que se encontram (mesmo apelido) são unidos.
 * Falha aqui nunca atrapalha o salvamento do produto.
 */
const aprender = async (nome, apelidos) => {
    try {
        const lista = limparApelidos(apelidos, nome);
        if (!lista.length) return;
        const AliasGroup = require('../models/AliasGroup');
        const termos = lista.map((a) => a.toLowerCase());
        const ks = new Set(termos.map(chave));
        const nomeProduto = String(nome).trim().slice(0, 80);
        const existentes = await AliasGroup.find({}).lean();
        // une com grupos que já tenham algum destes apelidos
        const iguais = existentes.filter((g) => (g.terms || []).some((t) => ks.has(chave(t))));
        const uniao = (listas) => { const m = new Map(); listas.flat().forEach((t) => { if (!m.has(chave(t))) m.set(chave(t), t); }); return [...m.values()]; };
        const terms = uniao([...iguais.map((g) => g.terms || []), termos]).slice(0, 40);
        const names = uniao([...iguais.map((g) => g.names || []), [nomeProduto]]).slice(0, 40);
        if (iguais.length) {
            await AliasGroup.updateOne({ _id: iguais[0]._id }, { $set: { terms, names } });
            if (iguais.length > 1) await AliasGroup.deleteMany({ _id: { $in: iguais.slice(1).map((g) => g._id) } });
        } else {
            await AliasGroup.create({ terms, names });
        }
    } catch (e) { require('./logger').warn(`[apelidos] não foi possível aprender: ${e.message}`); }
};

module.exports = { DICIONARIO, MAX_APELIDOS, limparApelidos, sugerir, carregarContexto, aprender, chave };
