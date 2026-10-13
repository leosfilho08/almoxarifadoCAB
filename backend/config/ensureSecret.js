/**
 * Garante um JWT_SECRET forte. Se o .env ainda tiver o valor de exemplo (ou um segredo curto),
 * gera 64 bytes aleatórios e grava no próprio .env — sem depender de alguém lembrar de trocar.
 * Efeito colateral único: quem estava logado precisa entrar de novo.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const fraco = (s) => !s || s.length < 32 || /troque|change|secret|segredo|exemplo|gap_cab/i.test(s);

const ensureJwtSecret = () => {
    if (!fraco(process.env.JWT_SECRET)) return false;
    const novo = crypto.randomBytes(48).toString('base64url');
    process.env.JWT_SECRET = novo;
    const arquivo = require('./dataDir').caminhos.config;   // gap.env na pasta de dados
    try {
        let conteudo = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : '';
        conteudo = /^JWT_SECRET=.*$/m.test(conteudo)
            ? conteudo.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${novo}`)
            : `${conteudo.trimEnd()}\nJWT_SECRET=${novo}\n`;
        fs.writeFileSync(arquivo, conteudo);
        console.log(`✔ JWT_SECRET forte gerado e gravado em ${arquivo} (quem estava logado precisa entrar de novo).`);
    } catch (e) {
        console.warn(`Aviso: segredo forte gerado só para esta execução (não foi possível gravar o .env: ${e.message}).`);
    }
    return true;
};

module.exports = { ensureJwtSecret, fraco };
