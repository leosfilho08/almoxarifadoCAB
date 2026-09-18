import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const apiTarget = env.VITE_API_PROXY || 'http://localhost:4000';
    return {
        plugins: [react()],
        resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
        server: {
            port: 3000,
            host: '0.0.0.0',
            // Em desenvolvimento, /api é encaminhado ao backend (sem problemas de CORS)
            proxy: { '/api': { target: apiTarget, changeOrigin: true } },
        },
        build: {
            outDir: 'dist',
            sourcemap: false,
            chunkSizeWarningLimit: 800,
            rollupOptions: {
                output: {
                    manualChunks: {
                        react: ['react', 'react-dom'],
                        vendor: ['react-hot-toast', 'qrcode', 'tailwind-merge'],
                    },
                },
            },
        },
    };
});
