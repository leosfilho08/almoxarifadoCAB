/**
 * Importa endereços de fornecedores de um arquivo CSV (colunas: cnpj;nome;endereco).
 * Serve para quando o servidor não consegue consultar a Receita (firewall/403): a lista de CNPJs sai do sistema,
 * os endereços são preenchidos por fora e o arquivo volta pela tela de Fornecedores.
 * Regras: casa pelo CNPJ (só números); só grava em fornecedor ATIVO com endereço VAZIO; nunca troca endereço já digitado.
 */
const digitos = (v) => String(v || '').replace(/\D/g, '');
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

// Divide uma linha respeitando aspas ("a;b" fica numa célula só)
const dividirLinha = (linha, sep) => {
    const cel = []; let atual = ''; let aspas = false;
    for (let i = 0; i < linha.length; i++) {
        const c = linha[i];
        if (aspas) {
            if (c === '"' && linha[i + 1] === '"') { atual += '"'; i++; }
            else if (c === '"') aspas = false;
            else atual += c;
        } else if (c === '"') aspas = true;
        else if (c === sep) { cel.push(atual); atual = ''; }
        else atual += c;
    }
    cel.push(atual);
    return cel.map((x) => x.trim());
};

const lerArquivoEnderecos = (texto) => {
    const linhas = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (!linhas.length) return [];
    const sep = [';', '\t', ','].map((s) => [s, linhas[0].split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    let iCnpj = 0; let iEnd = -1; let inicio = 0;
    const cab = dividirLinha(linhas[0], sep).map(norm);
    if (!cab.some((c) => digitos(c).length === 14)) {            // primeira linha é cabeçalho
        inicio = 1;
        const c = cab.findIndex((x) => x === 'cnpj');
        const e = cab.findIndex((x) => /^(endereco|address|logradouro)/.test(x));
        if (c >= 0) iCnpj = c;
        iEnd = e;
    }
    return linhas.slice(inicio).map((l) => {
        const cel = dividirLinha(l, sep);
        const end = iEnd >= 0 ? cel[iEnd] : cel[cel.length - 1];
        return { cnpj: digitos(cel[iCnpj]), address: String(end || '').replace(/\s+/g, ' ').trim() };
    });
};

const aplicarEnderecos = async ({ fornecedores, linhas, salvar }) => {
    const porCnpj = new Map();
    fornecedores.forEach((f) => { const d = digitos(f.cnpj); if (d.length === 14) { if (!porCnpj.has(d)) porCnpj.set(d, []); porCnpj.get(d).push(f); } });
    const r = { preenchidos: 0, jaTinham: 0, naoEncontrados: 0, invalidos: 0, nomes: [] };
    const vistos = new Set();
    for (const { cnpj, address } of linhas) {
        if (cnpj.length !== 14 || !address || address.length < 8) { r.invalidos++; continue; }
        if (vistos.has(cnpj)) continue;
        vistos.add(cnpj);
        const alvos = porCnpj.get(cnpj);
        if (!alvos) { r.naoEncontrados++; continue; }
        for (const f of alvos) {
            if (f.isActive === false || String(f.address || '').trim()) { r.jaTinham++; continue; }
            await salvar(f, address.slice(0, 300));
            r.preenchidos++; r.nomes.push(f.tradeName || f.name);
        }
    }
    return r;
};

module.exports = { lerArquivoEnderecos, aplicarEnderecos };
