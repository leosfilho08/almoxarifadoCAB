/**
 * Itens do cupom fiscal (NFC-e) a partir da consulta pública da SEFAZ.
 *
 * A NFC-e não é distribuída por certificado: o que existe é a página pública que abre pelo QR Code do cupom.
 * Este módulo (1) busca essa página quando o link do QR Code está disponível e (2) lê o texto da página,
 * venha ela do servidor ou colada pela pessoa. Cada estado monta a página de um jeito; por isso a leitura
 * é por TEXTO (padrões "Qtde.: … UN: … Vl. Unit.: … Vl. Total …") e, quando não reconhece nada, o sistema
 * diz o motivo (captcha, login, layout diferente) e pede o texto colado.
 */
const { extractKey } = require('./fiscalKey');

const LIMITE_BYTES = 1.5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/** Só páginas de órgãos públicos (*.gov.br): evita usar o servidor para acessar qualquer endereço. */
const urlPermitida = (texto) => {
    let u;
    try { u = new URL(String(texto)); } catch { return null; }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    if (u.port && !['80', '443'].includes(u.port)) return null;
    const host = u.hostname.toLowerCase();
    if (!/^[a-z0-9.-]+\.gov\.br$/.test(host)) return null;
    return u;
};

/** Chave de 44 dígitos num texto longo: contínua ou em 11 grupos de 4 (como vem impressa no cupom). */
const acharChave = (texto) => {
    const t = String(texto || '');
    const p = /(?<!\d)\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}[ ]\d{4}(?!\d)/.exec(t);
    if (p) return p[0].replace(/ /g, '');
    const q = /[?&]p=(\d{44})/.exec(t) || /(?<!\d)\d{44}(?!\d)/.exec(t);
    return q ? (q[1] || q[0]) : '';
};

/** Primeiro endereço http(s) encontrado no texto (o QR Code do cupom vem como link). */
const acharUrl = (input) => { const m = /https?:\/\/[^\s"'<>]+/i.exec(String(input || '')); return m ? m[0] : ''; };

const entidades = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ccedil: 'ç', atilde: 'ã', otilde: 'õ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô', Ccedil: 'Ç', Atilde: 'Ã', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú' };
const htmlParaTexto = (html) => String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\s*br\s*\/?>|<\/(tr|p|div|li|h\d|table|section)>/gi, '\n')
    .replace(/<\/(td|th|span)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-zA-Z]+);/g, (m, n) => entidades[n] ?? m)
    .replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

const numero = (s) => { const n = parseFloat(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const NUM = '(\\d[\\d.]*(?:,\\d+)?)';

/** Lê o texto da página/cupom. Devolve null se não achar itens. */
const lerTexto = (entrada) => {
    const bruto = String(entrada || '');
    const texto = /<\s*(html|body|table|tr|td|div|span)\b/i.test(bruto) ? htmlParaTexto(bruto) : bruto.replace(/\r/g, '').replace(/[ \t ]+/g, ' ');
    const linear = texto.replace(/\n/g, ' ');

    // "NOME (Código: 123) Qtde.: 2 UN: UN Vl. Unit.: 4,50 Vl. Total 9,00"
    const reItem = new RegExp(`([^\\n]{2,120}?)\\s*\\(\\s*C[óo]digo:?\\s*([^)]*)\\)\\s*Qtde?\\.?:?\\s*${NUM}\\s*UN:?\\s*([A-Za-zÀ-ú.]{1,6})\\s*Vl\\.?\\s*Unit\\.?:?\\s*(?:R\\$)?\\s*${NUM}\\s*Vl\\.?\\s*Total:?\\s*(?:R\\$)?\\s*${NUM}`, 'gi');
    // Variante sem "(Código: x)": "NOME Qtde.: 2 UN: UN Vl. Unit.: 4,50 Vl. Total 9,00"
    const reSemCodigo = new RegExp(`([^\\n]{2,120}?)\\s+Qtde?\\.?:?\\s*${NUM}\\s*UN:?\\s*([A-Za-zÀ-ú.]{1,6})\\s*Vl\\.?\\s*Unit\\.?:?\\s*(?:R\\$)?\\s*${NUM}\\s*Vl\\.?\\s*Total:?\\s*(?:R\\$)?\\s*${NUM}`, 'gi');

    const itens = [];
    const aceitar = (nome, codigo, q, un, vu, vt) => {
        const qtd = numero(q), vlUnit = numero(vu), vlTotal = numero(vt);
        if (!(qtd > 0) || Number.isNaN(vlUnit) || Number.isNaN(vlTotal)) return;
        itens.push({ codigo: String(codigo || '').trim(), nome: nome.replace(/\s+/g, ' ').trim(), qtd, un: String(un).toUpperCase().replace(/\.$/, ''), vlUnit, vlTotal });
    };
    // processa linha a linha (cada item costuma ocupar uma linha ou bloco); sem quebras, tenta no texto corrido
    const blocos = texto.includes('\n') ? texto.split('\n') : [linear];
    for (const b of blocos) {
        const achou = [...b.matchAll(reItem)];
        if (achou.length) achou.forEach((m) => aceitar(m[1], m[2], m[3], m[4], m[5], m[6]));
        else [...b.matchAll(reSemCodigo)].forEach((m) => aceitar(m[1], '', m[2], m[3], m[4], m[5]));
    }
    // texto sem quebras de linha: um item "engole" o anterior; refaz no texto corrido separando por "Vl. Total x,xx"
    if (!itens.length && linear.length > 0) {
        for (const parte of linear.split(new RegExp(`(?<=Vl\\.?\\s*Total:?\\s*(?:R\\$)?\\s*${NUM})\\s`, 'i'))) {
            const m = reItem.exec(parte); reItem.lastIndex = 0;
            if (m) aceitar(m[1], m[2], m[3], m[4], m[5], m[6]);
        }
    }
    if (!itens.length) return null;

    const cnpj = /CNPJ:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i.exec(linear)?.[1]?.replace(/\D/g, '') || '';
    // nome do emitente: linha logo antes de "CNPJ" (ou texto antes do CNPJ, sem rótulos)
    let nome = '';
    const antes = texto.slice(0, Math.max(0, texto.search(/CNPJ:?\s*\d{2}\.?\d{3}/i)));
    const linhasAntes = antes.split('\n').map((l) => l.trim()).filter(Boolean);
    nome = (linhasAntes[linhasAntes.length - 1] || '').replace(/^(raz[ãa]o social|nome|emitente|estabelecimento):?\s*/i, '').trim();
    if (!nome || nome.length > 120) nome = '';
    const chave = acharChave(linear);
    const data = /Emiss[ãa]o:?\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/i.exec(linear);
    const emissao = data ? `${data[3]}-${data[2]}-${data[1]}T${data[4] ? (data[4].length === 5 ? data[4] + ':00' : data[4]) : '12:00:00'}-03:00` : '';
    const totalDoc = numero(/Valor\s+total(?:\s+R\$)?:?\s*(?:R\$)?\s*(\d[\d.]*,\d{2})/i.exec(linear)?.[1] ?? '');
    const desconto = numero(/Descontos?:?\s*(?:R\$)?\s*(\d[\d.]*,\d{2})/i.exec(linear)?.[1] ?? '');
    return {
        emitente: { nome, cnpj }, chave,
        numero: /N[úu]mero:?\s*(\d{1,9})/i.exec(linear)?.[1] || '', serie: /S[ée]rie:?\s*(\d{1,3})/i.exec(linear)?.[1] || '',
        emissao, itens, total: Number.isNaN(totalDoc) ? itens.reduce((s, i) => s + i.vlTotal, 0) : totalDoc, desconto: Number.isNaN(desconto) ? 0 : desconto,
        cancelada: /NFC-?e\s+cancelada|nota\s+cancelada|cancelamento\s+de\s+nfc-?e\s+homologado/i.test(linear),
    };
};

/** Por que a página não trouxe os itens? */
const diagnosticar = (html) => {
    const t = String(html || '');
    if (/captcha|g-recaptcha|hcaptcha|digite\s+os\s+caracteres|n[ãa]o\s+sou\s+um\s+rob[ôo]/i.test(t)) return { motivo: 'captcha', mensagem: 'A página do cupom pede confirmação de que você não é um robô (captcha). Abra o link no navegador, copie o texto da página e cole aqui.' };
    if (/acesso\.gov\.br|entrar\s+com\s+gov\.br|fa[çc]a\s+login|login\s+(?:com|gov)/i.test(t)) return { motivo: 'login', mensagem: 'A SEFAZ pede login (gov.br) para mostrar este cupom. Abra o link no navegador já entrando com a conta, copie o texto da página e cole aqui.' };
    if (/n[ãa]o\s+(?:foi\s+)?encontrad|inexistente|inv[áa]lid|n[ãa]o\s+localizad/i.test(t)) return { motivo: 'nao_encontrado', mensagem: 'A SEFAZ respondeu que não encontrou este cupom (confira a chave/QR Code ou tente de novo daqui a pouco: cupons muito recentes podem demorar a aparecer).' };
    return { motivo: 'layout', mensagem: 'Recebi a página, mas não reconheci a lista de itens (o layout da SEFAZ pode ser diferente). Abra o link no navegador, copie o texto da página e cole aqui.' };
};

/** Baixa a página pública (só *.gov.br, no máximo 3 redirecionamentos, 1,5 MB, 15 s). */
const baixarPagina = async (urlTexto, fetchImpl = fetch) => {
    let url = urlPermitida(urlTexto);
    if (!url) throw Object.assign(new Error('Endereço não permitido: só links de órgãos públicos (.gov.br).'), { status: 400 });
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
        const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 15000);
        let res;
        try { res = await fetchImpl(url.href, { redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (GAP-CAB almoxarifado)', Accept: 'text/html,*/*' } }); }
        catch (e) { throw Object.assign(new Error(ctl.signal.aborted ? 'A SEFAZ demorou demais para responder.' : 'Não consegui acessar a página da SEFAZ agora (sem conexão ou site fora do ar).'), { status: 502 }); }
        finally { clearTimeout(timer); }
        if ([301, 302, 303, 307, 308].includes(res.status)) {
            const prox = urlPermitida(new URL(res.headers.get('location') || '', url).href);
            if (!prox) throw Object.assign(new Error('A SEFAZ redirecionou para um endereço não permitido.'), { status: 502 });
            url = prox; continue;
        }
        if (!res.ok) throw Object.assign(new Error(`A SEFAZ respondeu HTTP ${res.status}.`), { status: 502 });
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > LIMITE_BYTES) throw Object.assign(new Error('A página da SEFAZ veio grande demais.'), { status: 502 });
        return { html: buf.toString('utf8'), url: url.href };
    }
    throw Object.assign(new Error('A SEFAZ redirecionou demais.'), { status: 502 });
};

const esc = (v) => String(v ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const un2 = (n) => Number(n).toFixed(2);

/**
 * Monta um XML no formato da NFC-e SÓ para reaproveitar a conferência de importação (fornecedor, produtos, apelidos).
 * Não é um documento fiscal e nunca é oferecido como XML para baixar.
 */
const montarXmlParaConferencia = (c, chaveFallback = '') => {
    const chave = c.chave || chaveFallback || '';
    const numeroNota = c.numero || (chave.length === 44 ? String(Number(chave.slice(25, 34))) : '0');
    const serie = c.serie || (chave.length === 44 ? String(Number(chave.slice(22, 25))) : '1');
    const cnpj = c.emitente.cnpj || (chave.length === 44 ? chave.slice(6, 20) : '');
    const itens = c.itens.map((i, n) => `<det nItem="${n + 1}"><prod><cProd>${esc(i.codigo || n + 1)}</cProd><cEAN>SEM GTIN</cEAN><xProd>${esc(i.nome)}</xProd><NCM></NCM><uCom>${esc(i.un)}</uCom><qCom>${i.qtd}</qCom><vUnCom>${i.vlUnit}</vUnCom><vProd>${un2(i.vlTotal)}</vProd></prod></det>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="${chave.length === 44 ? 'NFe' + chave : ''}" versao="4.00"><ide><mod>65</mod><serie>${esc(serie)}</serie><nNF>${esc(numeroNota)}</nNF>${c.emissao ? `<dhEmi>${esc(c.emissao)}</dhEmi>` : ''}</ide><emit><CNPJ>${esc(cnpj)}</CNPJ><xNome>${esc(c.emitente.nome || 'Fornecedor do cupom')}</xNome></emit>${itens}<total><ICMSTot><vNF>${un2(c.total)}</vNF><vDesc>${un2(c.desconto || 0)}</vDesc></ICMSTot></total></infNFe></NFe></nfeProc>`;
};

/** Link da consulta pública por chave (para a pessoa abrir no navegador quando não há link do QR Code). */
const LINKS_CONSULTA = { 26: 'http://nfce.sefaz.pe.gov.br/nfce/consulta' };

/**
 * Entrada: link do QR Code, chave de 44 dígitos, ou texto/HTML da página colado.
 * Resultado: { ok:true, cupom, xml } ou { ok:false, motivo, mensagem, link? }.
 */
const buscarCupom = async (input, { fetchImpl } = {}) => {
    const bruto = String(input || '').trim();
    if (!bruto) return { ok: false, motivo: 'vazio', mensagem: 'Cole o link do QR Code, a chave de acesso ou o texto da página do cupom.' };
    const chave = acharChave(bruto) || (/^[\d\s.\-]+$/.test(bruto) ? extractKey(bruto) : '') || '';
    // 1) texto/HTML colado com itens
    const colado = lerTexto(bruto);
    if (colado) return { ok: true, origem: 'colado', cupom: colado, xml: montarXmlParaConferencia(colado, chave) };
    // 2) link do QR Code: o servidor tenta abrir a página
    const link = acharUrl(bruto);
    if (link) {
        if (!urlPermitida(link)) return { ok: false, motivo: 'url', mensagem: 'Esse link não é de um órgão público (.gov.br). Cole o link do QR Code do cupom ou o texto da página.' };
        let pagina;
        try { pagina = await baixarPagina(link, fetchImpl); }
        catch (e) { return { ok: false, motivo: 'rede', mensagem: e.message, link }; }
        const cupom = lerTexto(pagina.html);
        if (cupom) return { ok: true, origem: 'sefaz', cupom, xml: montarXmlParaConferencia(cupom, chave) };
        const d = diagnosticar(pagina.html);
        return { ok: false, ...d, link: pagina.url };
    }
    // 3) só a chave: sem o link do QR Code não há como abrir a página sem captcha
    if (chave) return { ok: false, motivo: 'so_chave', mensagem: 'Só com a chave eu não consigo abrir a página (a SEFAZ pede captcha). Escaneie o QR Code do cupom (aparece o link) ou abra a consulta, copie o texto da página e cole aqui.', link: LINKS_CONSULTA[Number(chave.slice(0, 2))] || '' };
    return { ok: false, motivo: 'entrada', mensagem: 'Não reconheci o que foi colado: use o link do QR Code, os 44 números da chave ou o texto da página do cupom.' };
};

module.exports = { acharChave, urlPermitida, acharUrl, htmlParaTexto, lerTexto, diagnosticar, baixarPagina, montarXmlParaConferencia, buscarCupom };
