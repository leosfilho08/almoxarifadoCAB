/**
 * Chave de acesso da NF-e / NFC-e (44 dígitos).
 * O cupom fiscal traz essa chave impressa e dentro do QR Code; a partir dela dá
 * para identificar o fornecedor (CNPJ), o número e a data do documento — o que
 * evita digitar tudo à mão quando não há o arquivo XML.
 *
 * Layout: cUF(2) AAMM(4) CNPJ(14) mod(2) serie(3) nNF(9) tpEmis(1) cNF(8) cDV(1)
 */
const UFS = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };

/** Extrai os 44 dígitos de um texto: chave digitada, com espaços, ou link do QR Code do cupom. */
const extractKey = (input) => {
    const text = String(input || '');
    const fromUrl = /[?&]p=(\d{44})/.exec(text) || /chNFe=(\d{44})/i.exec(text);
    if (fromUrl) return fromUrl[1];
    const digits = text.replace(/\D/g, '');
    if (digits.length === 44) return digits;
    const m = /\d{44}/.exec(digits);
    return m ? m[0] : null;
};

/** Dígito verificador (módulo 11, pesos 2..9). */
const checkDigit = (key43) => {
    let weight = 2;
    let sum = 0;
    for (let i = key43.length - 1; i >= 0; i--) {
        sum += Number(key43[i]) * weight;
        weight = weight === 9 ? 2 : weight + 1;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
};

const isValidKey = (key) => /^\d{44}$/.test(key) && checkDigit(key.slice(0, 43)) === Number(key[43]);

const formatCnpj = (d) => (d && d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d || '');

/** Decompõe a chave em dados utilizáveis. */
const parseKey = (input) => {
    const key = extractKey(input);
    if (!key) return { ok: false, message: 'Não encontrei uma chave de acesso de 44 dígitos. Digite a chave impressa no cupom ou cole o link do QR Code.' };
    if (!isValidKey(key)) return { ok: false, message: 'Chave de acesso inválida (dígito verificador não confere). Confira os 44 dígitos.' };

    const uf = key.slice(0, 2);
    const year = 2000 + Number(key.slice(2, 4));
    const month = Number(key.slice(4, 6));
    const cnpj = key.slice(6, 20);
    const mod = key.slice(20, 22);
    const serie = key.slice(22, 25);
    const number = String(Number(key.slice(25, 34)));

    return {
        ok: true,
        key,
        state: UFS[Number(uf)] || uf,
        documentType: mod === '65' ? 'NFC-e' : mod === '55' ? 'NF-e' : 'Cupom',
        model: mod,
        series: String(Number(serie)),
        number,
        cnpj,
        cnpjFormatted: formatCnpj(cnpj),
        // A chave só traz ano e mês; o dia é confirmado pelo usuário
        issueMonth: `${year}-${String(month).padStart(2, '0')}`,
    };
};

module.exports = { extractKey, isValidKey, parseKey, formatCnpj, checkDigit };
