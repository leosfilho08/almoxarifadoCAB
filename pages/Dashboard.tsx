import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from '../components/Layout';
import Home from './Home';
import Products from './Products';
import Sectors from './Sectors';
import Orders from './Orders';
import NewOrder from './NewOrder';
import Reports from './Reports';
import Suppliers from './Suppliers';
import Users from './Users';
import Settings from './Settings';
import ProductEntries from './ProductEntries';
import Labels from './Labels';
import Patrimonies from './Patrimonies';
import PatrimonySectors from './PatrimonySectors';
import PatrimonyLocations from './PatrimonyLocations';
import PatrimonyResponsibles from './PatrimonyResponsibles';
import PatrimonyMovements from './PatrimonyMovements';
import type { OrderItem } from '../types';

const Dashboard: React.FC = () => {
    // O carrinho do "Novo Pedido" fica aqui (acima das rotas) para sobreviver
    // caso o usuário navegue para outra página e volte antes de finalizar.
    const [newOrderCart, setNewOrderCart] = useState<OrderItem[]>([]);
    const [newOrderSector, setNewOrderSector] = useState('');

    return (
        <Layout>
            <Routes>
                <Route index element={<Home />} />
                <Route path="products" element={<Products />} />
                <Route path="labels" element={<Labels />} />
                <Route path="entries" element={<ProductEntries />} />
                <Route path="patrimony" element={<Patrimonies />} />
                <Route path="patrimony-sectors" element={<PatrimonySectors />} />
                <Route path="patrimony-locations" element={<PatrimonyLocations />} />
                <Route path="patrimony-responsibles" element={<PatrimonyResponsibles />} />
                <Route path="patrimony-movements" element={<PatrimonyMovements />} />
                <Route path="sectors" element={<Sectors />} />
                <Route path="suppliers" element={<Suppliers />} />
                <Route path="users" element={<Users />} />
                <Route path="settings" element={<Settings />} />
                <Route
                    path="new-order"
                    element={
                        <NewOrder
                            cart={newOrderCart}
                            setCart={setNewOrderCart}
                            selectedSector={newOrderSector}
                            setSelectedSector={setNewOrderSector}
                        />
                    }
                />
                <Route path="reports" element={<Reports />} />
                <Route path="orders" element={<Orders />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Layout>
    );
};

export default Dashboard;
