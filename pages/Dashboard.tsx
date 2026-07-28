import React, { useState } from 'react';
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
import NotificationSettings from './NotificationSettings';
import AuditLogPage from './AuditLogPage';
import ProductEntries from './ProductEntries';
import Labels from './Labels';
import Patrimonies from './Patrimonies';
import PatrimonySectors from './PatrimonySectors';
import PatrimonyLocations from './PatrimonyLocations';
import PatrimonyResponsibles from './PatrimonyResponsibles';
import PatrimonyMovements from './PatrimonyMovements';
import type { OrderItem } from '../types';

const Dashboard: React.FC = () => {
    const [activeView, setActiveView] = useState('home');
    const [newOrderCart, setNewOrderCart] = useState<OrderItem[]>([]);
    const [newOrderSector, setNewOrderSector] = useState('');


    const renderView = () => {
        switch (activeView) {
            case 'products':
                return <Products />;
            case 'labels':
                return <Labels />;
            case 'entries':
                return <ProductEntries />;
            case 'patrimony':
                return <Patrimonies />;
            case 'patrimony-sectors':
                return <PatrimonySectors />;
            case 'patrimony-locations':
                return <PatrimonyLocations />;
            case 'patrimony-responsibles':
                return <PatrimonyResponsibles />;
            case 'patrimony-movements':
                return <PatrimonyMovements />;
            case 'sectors':
                return <Sectors />;
            case 'suppliers':
                return <Suppliers />;
            case 'users':
                return <Users />;
            case 'settings':
                return <Settings />;
            case 'notification-settings':
                return <NotificationSettings />;
            case 'audit-log':
                return <AuditLogPage />;
            case 'new-order':
                return <NewOrder 
                    setActiveView={setActiveView} 
                    cart={newOrderCart}
                    setCart={setNewOrderCart}
                    selectedSector={newOrderSector}
                    setSelectedSector={setNewOrderSector}
                />;
            case 'reports':
                return <Reports />;
            case 'orders':
                return <Orders />;
            case 'home':
            default:
                return <Home setActiveView={setActiveView} />;
        }
    };

    return (
        <Layout activeView={activeView} setActiveView={setActiveView}>
            {renderView()}
        </Layout>
    );
};

export default Dashboard;