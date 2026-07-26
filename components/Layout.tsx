
import React from 'react';
import Header from './Header';

interface LayoutProps {
    children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
    return (
        <div className="min-h-screen bg-apple-bg">
            <Header />
            {/* Desktop: offset content by sidebar width. Mobile: offset by top bar height */}
            <main className="lg:ml-[260px] pt-14 lg:pt-0">
                <div className="px-6 lg:px-10 py-8 lg:py-10 max-w-[1400px]">
                    {children}
                </div>
            </main>
        </div>
    );
};

export default Layout;
