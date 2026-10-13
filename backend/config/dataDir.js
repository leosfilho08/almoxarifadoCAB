/**
 * Pasta de DADOS do GAP — fora da pasta do programa.
 *
 * Antes, fotos, backups, registros e configuração ficavam dentro da pasta do programa.
 * Quem atualizava extraindo a versão nova em outra pasta ficava sem as fotos (e sem a cópia
 * delas no backup). Agora tudo o que não é programa mora numa pasta fixa:
 *
 *   Linux/macOS: ~/GAP-dados            Windows: C:\Users\<usuário>\GAP-dados
 *   (ou a pasta definida em GAP_DATA_DIR)
 *
 *   GAP-dados/
 *     gap.env      configuração (segredo, e-mail, porta...) — vale para qualquer versão
 *     fotos/       fotos dos produtos
 *     backups/     backups automáticos (e cópia das fotos)
 *     logs/        registros do servidor
 *
 * Atualizar o sistema passa a ser só trocar a pasta do programa: os dados continuam aqui.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PASTA_PROGRAMA = path.join(__dirname, '..');
const DATA_DIR = path.resolve(process.env.GAP_DATA_DIR || path.join(os.homedir(), 'GAP-dados'));
const caminhos = {
    raiz: DATA_DIR,
    config: path.join(DATA_DIR, 'gap.env'),
    fotos: path.join(DATA_DIR, 'fotos'),
    backups: path.join(DATA_DIR, 'backups'),
    logs: path.join(DATA_DIR, 'logs'),
};

/** Copia (sem apagar a origem) os arquivos que ainda não existem no destino. */
const copiarFaltantes = (origem, destino) => {
    let copiados = 0;
    if (!fs.existsSync(origem)) return 0;
    fs.mkdirSync(destino, { recursive: true });
    for (const item of fs.readdirSync(origem, { withFileTypes: true })) {
        const de = path.join(origem, item.name); const para = path.join(destino, item.name);
        if (item.isDirectory()) copiados += copiarFaltantes(de, para);
        else if (!fs.existsSync(para)) { fs.copyFileSync(de, para); copiados++; }
    }
    return copiados;
};

/**
 * Prepara a pasta de dados e migra o que estiver na pasta do programa (versões até a 3.2).
 * Roda ANTES de qualquer módulo que use fotos, backups ou logs.
 */
const prepararPastaDeDados = (variaveisDoSistema = new Set()) => {
    const avisos = [];
    for (const p of [caminhos.raiz, caminhos.fotos, caminhos.backups, caminhos.logs]) fs.mkdirSync(p, { recursive: true });

    const fotos = copiarFaltantes(path.join(PASTA_PROGRAMA, 'uploads', 'produtos'), caminhos.fotos);
    const backups = copiarFaltantes(path.join(PASTA_PROGRAMA, 'backups'), caminhos.backups);
    if (fotos) avisos.push(`${fotos} foto(s) trazidas da pasta do programa`);
    if (backups) avisos.push(`${backups} arquivo(s) de backup trazidos da pasta do programa`);

    // Configuração: na primeira vez, guarda uma cópia do .env do programa na pasta de dados
    const envPrograma = path.join(PASTA_PROGRAMA, '.env');
    if (!fs.existsSync(caminhos.config) && fs.existsSync(envPrograma)) {
        fs.copyFileSync(envPrograma, caminhos.config);
        avisos.push('configuração copiada para a pasta de dados (gap.env)');
    }
    // Prioridade: variáveis do sistema > gap.env (pasta de dados) > .env do programa
    if (fs.existsSync(caminhos.config)) {
        const valores = require('dotenv').parse(fs.readFileSync(caminhos.config));
        for (const [chave, valor] of Object.entries(valores)) if (!variaveisDoSistema.has(chave)) process.env[chave] = valor;
    }

    // Os módulos de fotos, backup e log leem estes caminhos (a menos que o .env defina outros)
    // (uma pasta definida explicitamente no .env continua valendo)
    process.env.PHOTOS_DIR = process.env.PHOTOS_DIR || caminhos.fotos;
    process.env.BACKUP_DIR = process.env.BACKUP_DIR || caminhos.backups;
    process.env.LOG_DIR = process.env.LOG_DIR || caminhos.logs;
    return avisos;
};

module.exports = { DATA_DIR, caminhos, prepararPastaDeDados, copiarFaltantes, PASTA_PROGRAMA };
