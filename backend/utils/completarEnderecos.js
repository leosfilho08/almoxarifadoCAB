/**
 * Preenche o endereço dos fornecedores que ainda não têm, a partir do CNPJ (base pública da Receita).
 * Regras de segurança:
 *   - só mexe em fornecedor ATIVO, com CNPJ de 14 números e endereço VAZIO (nunca troca um endereço já digitado);
 *   - trabalha em lotes pequenos (a consulta pública limita a quantidade por minuto) e pausa entre uma consulta e outra;
 *   - se a internet cair ou o serviço recusar, para na hora e devolve o motivo, sem perder o que já foi gravado.
 * O trabalho de banco fica fora (recebe `salvar`) para dar para testar sem MongoDB.
 */
const digitos = (v) => String(v || '').replace(/\D/g, '');
const idDe = (f) => String(f._id || f.id);
const semEndereco = (f) => f.isActive !== false && !String(f.address || '').trim();
const temCnpj = (f) => digitos(f.cnpj).length === 14;
// Mensagens da consulta que indicam problema de conexão/serviço (e não "este CNPJ não existe")
const PROBLEMA_DE_CONEXAO = /internet|demorou|indispon|desativada/i;

const dormirPadrao = (ms) => new Promise((r) => setTimeout(r, ms));

const completarEnderecos = async ({ fornecedores, lookup, salvar, limite = 8, ignorar = [], espera = 300, dormir = dormirPadrao }) => {
    const ignorados = new Set(ignorar.map(String));
    const faltando = fornecedores.filter(semEndereco);
    const semCnpj = faltando.filter((f) => !temCnpj(f)).length;
    const pendentes = faltando.filter((f) => temCnpj(f) && !ignorados.has(idDe(f)));

    const resultados = [];
    let interrompido = null;
    for (const f of pendentes.slice(0, limite)) {
        const base = { id: idDe(f), nome: f.tradeName || f.name };
        const r = await lookup(f.cnpj);
        if (r.found && String(r.address || '').trim()) {
            await salvar(f, r.address.trim());
            resultados.push({ ...base, situacao: 'preenchido', endereco: r.address.trim() });
        } else if (r.found) {
            resultados.push({ ...base, situacao: 'sem-endereco', mensagem: 'A Receita não informa endereço para este CNPJ.' });
        } else if (PROBLEMA_DE_CONEXAO.test(r.message || '')) {
            interrompido = r.message;
            break;
        } else {
            resultados.push({ ...base, situacao: 'nao-encontrado', mensagem: r.message || 'CNPJ não encontrado.' });
        }
        await dormir(espera);
    }
    return { resultados, restantes: pendentes.length - resultados.length, semCnpj, interrompido };
};

module.exports = { completarEnderecos, semEndereco, temCnpj };
