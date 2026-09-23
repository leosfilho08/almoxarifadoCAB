/**
 * Consulta pública de CNPJ (BrasilAPI, dados da Receita Federal).
 * Usada só para PREENCHER o cadastro do fornecedor — o lançamento nunca depende dela:
 * sem internet, o formulário abre em branco com o CNPJ já preenchido.
 *
 * Configuração (.env):
 *   CNPJ_LOOKUP=false            desliga a consulta
 *   CNPJ_LOOKUP_URL=...          troca o serviço (deve terminar com "/")
 *   CNPJ_LOOKUP_TIMEOUT=6000     tempo limite em milissegundos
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

const lookupCnpj = async (rawCnpj) => {
    const cnpj = onlyDigits(rawCnpj);
    if (cnpj.length !== 14) return { found: false, message: 'CNPJ inválido (precisa ter 14 dígitos).' };
    if (String(process.env.CNPJ_LOOKUP || 'true').toLowerCase() === 'false') {
        return { found: false, cnpj, message: 'Consulta de CNPJ desativada no servidor (CNPJ_LOOKUP=false).' };
    }

    const base = process.env.CNPJ_LOOKUP_URL || 'https://brasilapi.com.br/api/cnpj/v1/';
    const timeout = Number(process.env.CNPJ_LOOKUP_TIMEOUT) || 6000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
        const resp = await fetch(`${base}${cnpj}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
        if (resp.status === 404) return { found: false, cnpj, message: 'CNPJ não encontrado na base pública da Receita.' };
        if (!resp.ok) return { found: false, cnpj, message: `Consulta indisponível no momento (HTTP ${resp.status}).` };
        const d = await resp.json();

        const endereco = [d.logradouro && `${title(d.descricao_tipo_de_logradouro || '')} ${d.logradouro}`.trim(), d.numero, d.bairro, d.municipio, d.uf]
            .filter(Boolean).join(', ');

        return {
            found: true,
            cnpj,
            name: title(d.razao_social || d.nome || ''),
            tradeName: title(d.nome_fantasia || ''),
            phone: formatPhone(d.ddd_telefone_1?.slice(0, 2), d.ddd_telefone_1?.slice(2)) || title(d.ddd_telefone_1 || ''),
            email: title(d.email || '').toLowerCase(),
            address: endereco,
            city: title(d.municipio || ''),
            state: title(d.uf || ''),
            status: title(d.descricao_situacao_cadastral || ''),
            activity: title(d.cnae_fiscal_descricao || ''),
        };
    } catch (error) {
        const msg = error.name === 'AbortError'
            ? 'A consulta de CNPJ demorou demais (o servidor pode estar sem internet).'
            : 'Não foi possível consultar o CNPJ (servidor sem internet ou serviço fora do ar).';
        return { found: false, cnpj, message: msg };
    } finally {
        clearTimeout(timer);
    }
};

module.exports = { lookupCnpj };
