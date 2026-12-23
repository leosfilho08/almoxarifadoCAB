/**
 * Tamanho máximo do corpo JSON das requisições.
 * O padrão é pequeno; só as rotas que recebem lotes grandes têm limite maior.
 * Fotos, planilhas, XML e backup chegam como arquivo (multer) e têm limite próprio em cada rota.
 */
const express = require('express');

const PADRAO = '1mb';
const MAIORES = {
    '/api/admin/import': '50mb',   // importação de dados em JSON
    '/api/service-reports': '10mb', // relatórios com fotos e assinaturas
    '/api/productEntries': '10mb', // notas com muitos itens (conferência do XML)
    '/api/entry-drafts': '10mb',   // rascunho dessas mesmas notas
};

module.exports = (app) => {
    // As exceções vêm primeiro: depois de lido, o corpo não é lido de novo pelo padrão
    for (const [rota, limite] of Object.entries(MAIORES)) app.use(rota, express.json({ limit: limite }));
    app.use(express.json({ limit: PADRAO }));
};
module.exports.PADRAO = PADRAO;
module.exports.MAIORES = MAIORES;
