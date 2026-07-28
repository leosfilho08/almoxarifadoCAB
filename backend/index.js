const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Carrega `backend/.env` se existir (uso local/manual). Se não existir,
// NÃO cai para `.env.example` — esse arquivo é só um modelo, versionado no
// git, e nunca deve ser usado como configuração real (ex: JWT_SECRET de
// exemplo assinando tokens de verdade). Sem `.env`, o processo segue com as
// variáveis de ambiente já definidas pela plataforma (Docker, systemd, etc.);
// se faltar algo essencial, o validateEnv() abaixo falha alto e explica o quê.
const envFile = path.resolve(__dirname, '.env');
if (fs.existsSync(envFile)) {
    dotenv.config({ path: envFile });
} else {
    console.warn('Aviso: backend/.env não encontrado. Usando variáveis de ambiente já definidas no processo (se houver). Copie backend/.env.example para backend/.env para desenvolvimento local.');
}

const validateEnv = require('./config/validateEnv');
validateEnv();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const { seedDatabase } = require('./config/seeder');

// Rotas
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const sectorRoutes = require('./routes/sectorRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const orderRoutes = require('./routes/orderRoutes');
const productEntryRoutes = require('./routes/productEntryRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publicRoutes = require('./routes/publicRoutes');
const patrimonyRoutes = require('./routes/patrimonyRoutes');
const patrimonySectorRoutes = require('./routes/patrimonySectorRoutes');
const patrimonyLocationRoutes = require('./routes/patrimonyLocationRoutes');
const patrimonyResponsibleRoutes = require('./routes/patrimonyResponsibleRoutes');
const patrimonyMovementRoutes = require('./routes/patrimonyMovementRoutes');
const errorHandler = require('./middleware/errorHandler');

// Conecta ao banco de dados
connectDB().then(() => {
    // Popula o banco com dados iniciais se ele estiver vazio
    seedDatabase();
});

const app = express();
const PORT = process.env.PORT || 4000;

// Origens permitidas para CORS. Em desenvolvimento, libera qualquer origem
// para facilitar o acesso via IP local; em produção, exige CORS_ORIGIN.
const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
        if (process.env.NODE_ENV !== 'production' || !origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error('Origem não permitida pela política de CORS.'));
    },
};

// Middlewares
app.use(helmet());
app.use(cors(corsOptions));
// 5mb: dá margem para payloads com imagem embutida em base64 (ex: foto de
// setor de patrimônio), que já chegam comprimidas pelo frontend mas ainda
// carregam ~33% de overhead do próprio base64.
app.use(express.json({ limit: '5mb' }));

// Rota de "saúde" da API
app.get('/', (req, res) => {
    res.send('API GAP com MongoDB está online!');
});

// Montagem das Rotas
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/products', productRoutes);
app.use('/categories', categoryRoutes);
app.use('/sectors', sectorRoutes);
app.use('/suppliers', supplierRoutes);
app.use('/orders', orderRoutes);
app.use('/product-entries', productEntryRoutes);
app.use('/admin', adminRoutes);
app.use('/public', publicRoutes);
app.use('/patrimony', patrimonyRoutes);
app.use('/patrimony-sectors', patrimonySectorRoutes);
app.use('/patrimony-locations', patrimonyLocationRoutes);
app.use('/patrimony-responsibles', patrimonyResponsibleRoutes);
app.use('/patrimony-movements', patrimonyMovementRoutes);

// Middleware de tratamento de erros global (deve ser o último middleware)
app.use(errorHandler);

const startServer = (port) => {
    const server = app.listen(port, () => {
        console.log(`Servidor rodando em http://localhost:${port}`);
    });

    server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
            const fallbackPort = port + 1;
            console.warn(`Porta ${port} já está em uso. Tentando ${fallbackPort}...`);
            startServer(fallbackPort);
        } else {
            console.error('Erro ao iniciar servidor:', error);
            process.exit(1);
        }
    });
};

startServer(PORT);
