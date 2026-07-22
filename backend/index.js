require('dotenv').config();
const express = require('express');
const cors = require('cors');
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

// Middlewares
app.use(cors());
app.use(express.json({ limit: '50mb' }));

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

app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});
