// Variáveis já definidas no sistema (ex.: serviço, linha de comando) têm prioridade sobre os arquivos
const variaveisDoSistema = new Set(Object.keys(process.env));
require('dotenv').config();
// Pasta de dados FORA do programa (fotos, backups, logs e configuração sobrevivem às atualizações)
const avisosDados = require('./config/dataDir').prepararPastaDeDados(variaveisDoSistema);
require('./config/ensureSecret').ensureJwtSecret();   // gera segredo forte se o .env tiver o de exemplo
require('./config/mongoosePlugins'); // precisa vir antes de qualquer model

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const connectDB = require('./config/db');
const { seedDatabase } = require('./config/seeder');
const { normalizeLegacyData } = require('./config/migrations');
const { securityHeaders, avisosDeConfiguracao } = require('./utils/security');
const { iniciarBackupAutomatico } = require('./utils/autoBackup');
const log = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const WEB_PORT = Number(process.env.WEB_PORT) || 0; // porta extra opcional (ex.: 3000, p/ QR Codes antigos)

app.disable('x-powered-by');
app.set('trust proxy', true);

// ── Middlewares ────────────────────────────────────────────────────────────────
app.disable('x-powered-by');
app.use(securityHeaders);                      // cabeçalhos de proteção HTTP
app.use(compression({ threshold: 1024 }));  // gzip nas respostas (JSON grandes ficam ~80% menores)
app.use(cors());
require('./middleware/bodyLimits')(app);   // limite pequeno; maior só onde há lote grande

// ── API ────────────────────────────────────────────────────────────────────────
const api = express.Router();
api.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
api.use('/auth', require('./routes/authRoutes'));
api.use('/users', require('./routes/userRoutes'));
api.use('/products', require('./routes/productRoutes'));
api.use('/categories', require('./routes/categoryRoutes'));
api.use('/sectors', require('./routes/sectorRoutes'));
api.use('/suppliers', require('./routes/supplierRoutes'));
api.use('/orders', require('./routes/orderRoutes'));
api.use('/productEntries', require('./routes/productEntryRoutes'));
api.use('/purchase-orders', require('./routes/purchaseOrderRoutes'));
api.use('/purchase-requests', require('./routes/purchaseRequestRoutes').router);
api.use('/entry-drafts', require('./routes/entryDraftRoutes'));
api.use('/admin', require('./routes/adminRoutes'));
api.use('/public', require('./routes/publicRoutes'));
api.use('/patrimony', require('./routes/patrimonyRoutes'));
api.use('/patrimony-sectors', require('./routes/patrimonySectorRoutes'));
api.use('/patrimony-locations', require('./routes/patrimonyLocationRoutes'));
api.use('/storage-locations', require('./routes/storageLocationRoutes'));
api.use('/client-errors', require('./routes/clientErrorRoutes'));
api.use('/fiscal', require('./routes/fiscalRoutes'));
api.use('/patrimony-responsibles', require('./routes/patrimonyResponsibleRoutes'));
api.use('/patrimony-movements', require('./routes/patrimonyMovementRoutes'));
api.use('/patrimony-terms', require('./routes/patrimonyTermRoutes'));
api.use('/equipment-loans', require('./routes/equipmentLoanRoutes'));
api.use('/service-reports', require('./routes/serviceReportRoutes'));
api.use('/product-lots', require('./routes/productLotRoutes'));
api.use('/patrimony-maintenance', require('./routes/patrimonyMaintenanceRoutes'));
api.use('/patrimony-inventories', require('./routes/patrimonyInventoryRoutes'));
api.use('/reports', require('./routes/reportRoutes'));
api.use('/stock-counts', require('./routes/stockCountRoutes'));
api.use('/conference-lists', require('./routes/conferenceListRoutes'));
api.use('/notifications', require('./routes/notificationRoutes'));
api.use('/settings', require('./routes/settingsRoutes'));
api.use((req, res) => res.status(404).json({ message: `Rota da API não encontrada: ${req.method} ${req.originalUrl}` }));

app.use('/api', api);

// Fotos dos produtos (públicas: aparecem também no pedido pelo QR e na etiqueta)
const fotosProdutos = require('./utils/productPhotos');
app.use(fotosProdutos.URL_BASE, express.static(fotosProdutos.PASTA, { maxAge: '30d', immutable: true, fallthrough: false }));

// Instalação do certificado nos celulares (aberto de propósito, mesmo sem login: é só o certificado público)
const certificados = require('./utils/certificados');
app.get('/cab-ca.crt', certificados.baixarAutoridade);
app.get('/instalar-certificado', certificados.paginaInstalacao);

// ── Frontend (build de produção) ──────────────────────────────────────────────
// Se existir a pasta frontend/dist, o próprio backend entrega o sistema:
// basta acessar http://IP-DO-SERVIDOR:PORT
const distDir = path.resolve(process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend', 'dist'));
const hasFrontend = fs.existsSync(path.join(distDir, 'index.html'));

if (hasFrontend) {
    // Arquivos com hash no nome podem ficar em cache por 1 ano
    app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '365d' }));
    app.use(express.static(distDir, {
        maxAge: '1h', index: false,
        // O service worker nunca fica em cache: é por ele que as atualizações chegam aos aparelhos
        setHeaders: (res, arquivo) => { if (/[\\/]sw\.js$/.test(arquivo)) res.setHeader('Cache-Control', 'no-cache'); },
    }));
    // SPA: qualquer outra rota GET devolve o index.html (inclusive /public/label/:id dos QR Codes)
    app.get(/^\/(?!api\/).*/, (req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distDir, 'index.html'));
    });
} else {
    app.get('/', (req, res) => res.send('API GAP online. Frontend não compilado: rode "npm run build" na pasta frontend ou use "npm run dev".'));
}

// Tratamento global de erros (sempre o último)
app.use(errorHandler);

// ── Inicialização ─────────────────────────────────────────────────────────────
(async () => {
    await connectDB();
    await seedDatabase();
    await normalizeLegacyData(); // completa campos ausentes em dados restaurados de backups antigos
    iniciarBackupAutomatico();   // backup diário verificado
    require('./utils/monthlyEmail').iniciarEnvioMensal();
    require('./utils/reservationExpiry').iniciarExpiracaoDeReservas();
    require('./utils/notasFiscais').iniciarSincronizacaoFiscal();   // traz notas da Receita (se houver certificado)   // libera reservas paradas (se configurado)   // resumo mensal para a direção (se configurado)
    // Fotos citadas no cadastro que sumiram do disco voltam da cópia do backup
    // Fotos citadas que sumiram: primeiro do backup; depois, das pastas de versões antigas do programa
    fotosProdutos.recuperarDoBackup(require('./utils/autoBackup').PASTA)
        .then((n) => { if (n) log.info(`Fotos recuperadas do backup: ${n}`); return require('./utils/photoRecovery').recuperarFotos(); })
        .then((r) => { if (r?.recuperadas) log.info(`Fotos recuperadas de instalações antigas: ${r.recuperadas} (de ${r.faltavam})`); if (r?.aindaFaltando) log.warn(`Ainda faltam ${r.aindaFaltando} arquivo(s) de foto — veja Configurações → Pasta de dados.`); })
        .catch((e) => log.warn(`Recuperação de fotos: ${e.message}`));
    for (const aviso of avisosDeConfiguracao()) log.warn(`Configuração: ${aviso}`);
    log.info(`Pasta de dados: ${require('./config/dataDir').DATA_DIR}`);
    for (const a of avisosDados) log.info(`Pasta de dados: ${a}`);

    // Garante os índices (performance de listagens e relatórios)
    const mongoose = require('mongoose');
    await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes().catch((e) => console.warn(`  Aviso ao criar índices de ${m.modelName}: ${e.message}`))));

    const { getPublicUrl } = require('./utils/network');
    const onListen = (port) => () => {
        console.log(`✔ Servidor GAP rodando em http://localhost:${port}${hasFrontend ? '' : ' (somente API)'}`);
        if (port === PORT) {
            const pub = getPublicUrl();
            if (pub.url) console.log(`  Acesso pela rede e QR Codes: ${pub.url}${pub.source === 'env' ? ' (PUBLIC_URL do .env)' : ' (IP detectado automaticamente)'}`);
            else console.log('  Aviso: não foi possível detectar o IP da rede. Defina PUBLIC_URL no .env para os QR Codes.');
        }
    };
    /*
     * HTTPS opcional: com HTTPS_CERT e HTTPS_KEY no .env (arquivos .pem), o sistema responde
     * em https:// e senhas/tokens deixam de trafegar em texto aberto na rede.
     * HTTPS_PORT (padrão 443) recebe as conexões seguras; a porta normal redireciona para ela.
     */
    const certificado = process.env.HTTPS_CERT && process.env.HTTPS_KEY;
    if (certificado) {
        try {
            const fs = require('fs');
            const https = require('https');
            const opcoes = { cert: fs.readFileSync(process.env.HTTPS_CERT), key: fs.readFileSync(process.env.HTTPS_KEY) };
            const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 443;
            https.createServer(opcoes, app).listen(HTTPS_PORT, '0.0.0.0', () => log.info(`HTTPS ativo na porta ${HTTPS_PORT}`));
            // A porta antiga continua respondendo, mas manda para o endereço seguro
            const http = require('http');
            http.createServer((req, res) => {
                // O celular ainda não confia no certificado: estas duas páginas precisam abrir em http://
                if (req.url === '/instalar-certificado') return certificados.paginaInstalacao(req, res);
                if (req.url === '/cab-ca.crt') return certificados.baixarAutoridade(req, res);
                const host = String(req.headers.host || '').replace(/:\d+$/, '');
                res.writeHead(301, { Location: `https://${host}${HTTPS_PORT === 443 ? '' : `:${HTTPS_PORT}`}${req.url}` });
                res.end();
            }).listen(PORT, '0.0.0.0', () => log.info(`Porta ${PORT} redirecionando para HTTPS`));
            return;
        } catch (e) {
            log.error(`Não foi possível ativar o HTTPS (${e.message}). Seguindo em HTTP.`);
        }
    }

    app.listen(PORT, '0.0.0.0', onListen(PORT));
    if (WEB_PORT && WEB_PORT !== PORT) app.listen(WEB_PORT, '0.0.0.0', onListen(WEB_PORT));
})();
