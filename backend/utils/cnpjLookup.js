/**
 * Consulta pública de CNPJ (dados da Receita Federal) com FONTES DE RESERVA.
 * Usada só para PREENCHER o cadastro do fornecedor — o lançamento nunca depende dela:
 * sem internet, o formulário abre em branco com o CNPJ já preenchido.
 *
 * Ordem das fontes (todas gratuitas e sem chave): BrasilAPI → CNPJá (aberta) → CNPJ.ws → ReceitaWS.
 * Se uma recusar (403 de bloqueio, 429 de limite, 5xx ou queda), passa para a próxima e a que recusou
 * "descansa" por um tempo, para não insistir. Só diz "CNPJ não encontrado" quando as fontes que
 * responderam concordam que ele não existe.
 *
 * Configuração (.env):
 *   CNPJ_LOOKUP=false            desliga a consulta
 *   CNPJ_LOOKUP_URL=...          troca a URL da BrasilAPI (deve terminar com "/")
 *   CNPJ_LOOKUP_TIMEOUT=6000     tempo limite por fonte, em milissegundos
 *   CNPJ_LOOKUP_ONLY=cnpja       usa só uma fonte (brasilapi | cnpja | cnpjws | receitaws)
 */
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
const title = (v) => String(v || '').trim();

const formatPhone = (ddd, num) => {
    const d = onlyDigits(ddd);
    const n = onlyDigits(num);
    if (!n) return '';
    const parte = n.length > 8 ? `${n.slice(0, 5)}-${n.slice(5)}` : `${n.slice(0, 4)}-${n.slice(4)}`;
    return d ? `(${d}) ${parte}` : parte;
};
const monta = (...partes) => partes.map((p) => title(p)).filter(Boolean).join(', ');
const telefoneInteiro = (t) => { const d = onlyDigits(t); return d.length >= 10 ? formatPhone(d.slice(0, 2), d.slice(2)) : title(t); };

// ─────────────── cada fonte devolve os mesmos campos ───────────────
const FONTES = [
    {
        id: 'brasilapi', nome: 'BrasilAPI',
        url: (cnpj) => `${process.env.CNPJ_LOOKUP_URL || 'https://brasilapi.com.br/api/cnpj/v1/'}${cnpj}`,
        ler: (d) => ({
            name: title(d.razao_social || d.nome), tradeName: title(d.nome_fantasia),
            phone: telefoneInteiro(d.ddd_telefone_1), email: title(d.email).toLowerCase(),
            address: monta(d.logradouro && `${title(d.descricao_tipo_de_logradouro)} ${d.logradouro}`.trim(), d.numero, d.bairro, d.municipio, d.uf),
            city: title(d.municipio), state: title(d.uf), status: title(d.descricao_situacao_cadastral), activity: title(d.cnae_fiscal_descricao),
        }),
    },
    {
        // Acesso público do CNPJá: sem chave e sem parâmetros (5 consultas por segundo por IP)
        id: 'cnpja', nome: 'CNPJá', url: (cnpj) => `https://api.cnpja.com/v2/establishments/${cnpj}`,
        ler: (d) => {
            const a = d.address || {};
            const tel = (d.phones || [])[0] || {};
            return {
                name: title(d.company?.name || d.company?.legalName), tradeName: title(d.alias || d.tradeName),
                phone: formatPhone(tel.area, tel.number), email: title((d.emails || [])[0]?.address).toLowerCase(),
                address: monta(a.street, a.number, a.district, a.city, a.state),
                city: title(a.city), state: title(a.state), status: title(d.status?.text), activity: title(d.mainActivity?.text),
            };
        },
    },
    {
        // 3 consultas por minuto por IP
        id: 'cnpjws', nome: 'CNPJ.ws', url: (cnpj) => `https://publica.cnpj.ws/cnpj/${cnpj}`,
        ler: (d) => {
            const e = d.estabelecimento || {};
            return {
                name: title(d.razao_social), tradeName: title(e.nome_fantasia),
                phone: formatPhone(e.ddd1, e.telefone1), email: title(e.email).toLowerCase(),
                address: monta(e.logradouro && `${title(e.tipo_logradouro)} ${e.logradouro}`.trim(), e.numero, e.bairro, e.cidade?.nome, e.estado?.sigla),
                city: title(e.cidade?.nome), state: title(e.estado?.sigla), status: title(e.situacao_cadastral), activity: title(e.atividade_principal?.descricao),
            };
        },
    },
    {
        // 3 consultas por minuto por IP
        id: 'receitaws', nome: 'ReceitaWS', url: (cnpj) => `https://receitaws.com.br/v1/cnpj/${cnpj}`,
        ler: (d) => ({
            name: title(d.nome), tradeName: title(d.fantasia), phone: telefoneInteiro(String(d.telefone || '').split('/')[0]), email: title(d.email).toLowerCase(),
            address: monta(d.logradouro, d.numero, d.bairro, d.municipio, d.uf), city: title(d.municipio), state: title(d.uf), status: title(d.situacao), activity: title(d.atividade_principal?.[0]?.text),
        }),
        // A ReceitaWS responde 200 com {status:"ERROR"} quando o CNPJ não existe ou o limite estourou
        erroNoCorpo: (d) => (String(d.status).toUpperCase() === 'ERROR' ? String(d.message || '') : null),
    },
];

// Fontes que recusaram agora ficam de molho (evita insistir em bloqueio/limite)
const descansoAte = new Map();
const DESCANSO_MS = 60_000;
const _reiniciarDescanso = () => descansoAte.clear();

/** Resultado de UMA fonte: { ok, dados } | { naoExiste } | { falha: 'motivo' } */
const consultarFonte = async (fonte, cnpj, timeout) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        // O User-Agent identifica o programa (algumas fontes recusam requisições "anônimas" do Node)
        const resp = await fetch(fonte.url(cnpj), { signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': 'GAP-CAB/3 (almoxarifado escolar; consulta de fornecedor)' } });
        if (resp.status === 404) return { naoExiste: true };
        if (resp.status === 429 || resp.status === 403) { descansoAte.set(fonte.id, Date.now() + DESCANSO_MS); return { falha: `HTTP ${resp.status}` }; }
        if (!resp.ok) return { falha: `HTTP ${resp.status}` };
        const d = await resp.json();
        const erro = fonte.erroNoCorpo?.(d);
        if (erro !== null && erro !== undefined) {
            if (/muitas|too many|limite|exced/i.test(erro)) { descansoAte.set(fonte.id, Date.now() + DESCANSO_MS); return { falha: 'limite de consultas' }; }
            return { naoExiste: true };
        }
        return { ok: true, dados: fonte.ler(d) };
    } catch (error) {
        return { falha: error.name === 'AbortError' ? 'demorou demais' : 'sem conexão' };
    } finally {
        clearTimeout(timer);
    }
};

const lookupCnpj = async (rawCnpj) => {
    const cnpj = onlyDigits(rawCnpj);
    if (cnpj.length !== 14) return { found: false, message: 'CNPJ inválido (precisa ter 14 dígitos).' };
    if (String(process.env.CNPJ_LOOKUP || 'true').toLowerCase() === 'false') {
        return { found: false, cnpj, message: 'Consulta de CNPJ desativada no servidor (CNPJ_LOOKUP=false).' };
    }

    const timeout = Number(process.env.CNPJ_LOOKUP_TIMEOUT) || 6000;
    const so = String(process.env.CNPJ_LOOKUP_ONLY || '').toLowerCase();
    const fontes = FONTES.filter((f) => !so || f.id === so);
    const falhas = [];
    let naoExiste = 0;

    for (const fonte of fontes) {
        if ((descansoAte.get(fonte.id) || 0) > Date.now()) { falhas.push(`${fonte.nome}: em descanso`); continue; }
        const r = await consultarFonte(fonte, cnpj, timeout);
        if (r.ok) return { found: true, cnpj, fonte: fonte.nome, ...r.dados };
        if (r.naoExiste) naoExiste++;
        else falhas.push(`${fonte.nome}: ${r.falha}`);
    }

    // Só afirma "não encontrado" se alguma fonte respondeu isso e nenhuma outra pôde confirmar o contrário
    if (naoExiste > 0 && naoExiste + falhas.length === fontes.length && falhas.length < fontes.length) {
        return { found: false, cnpj, message: 'CNPJ não encontrado na base pública da Receita.' };
    }
    const todasSemConexao = falhas.length > 0 && falhas.every((f) => /sem conexão|demorou/.test(f));
    return {
        found: false, cnpj,
        message: todasSemConexao
            ? (falhas.some((f) => /demorou/.test(f)) ? 'A consulta de CNPJ demorou demais (o servidor pode estar sem internet).' : 'Não foi possível consultar o CNPJ (servidor sem internet ou serviço fora do ar).')
            : `Consulta indisponível no momento (${falhas.join('; ')}).`,
    };
};

module.exports = { lookupCnpj, _reiniciarDescanso, FONTES };
