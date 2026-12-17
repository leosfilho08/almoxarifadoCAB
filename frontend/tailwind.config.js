/** @type {import('tailwindcss').Config} */
// Neutros (gray/slate) usam variáveis CSS: no tema escuro a escala é invertida
// automaticamente (ver src/index.css), garantindo consistência em TODAS as telas.
const neutral = (name) => Object.fromEntries(
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`])
);

export default {
    darkMode: 'class',
    content: ['./index.html', './src/**/*.{ts,tsx}'],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"IBM Plex Sans"', 'Inter', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
                mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
            },
            // Estilo C: cantos mais retos e sombras discretas em todas as telas
            fontWeight: { extrabold: '700', black: '700' },
            borderRadius: { DEFAULT: '0.375rem', md: '0.375rem', lg: '0.375rem', xl: '0.5rem', '2xl': '0.625rem', '3xl': '0.75rem' },
            boxShadow: {
                sm: '0 1px 1px rgb(var(--shadow) / .05)',
                DEFAULT: '0 1px 2px rgb(var(--shadow) / .07)',
                md: '0 2px 6px -1px rgb(var(--shadow) / .09)',
                lg: '0 8px 20px -6px rgb(var(--shadow) / .14)',
                xl: '0 14px 30px -10px rgb(var(--shadow) / .18)',
                '2xl': '0 20px 44px -14px rgb(var(--shadow) / .24)',
            },
            colors: {
                gray: neutral('gray'),
                slate: neutral('slate'),
                // "ink" = slate fixo (não inverte) — para fundos que devem ser sempre escuros
                ink: { 700: '#2c3e63', 800: '#213352', 900: '#192741', 950: '#111c31' },
                surface: 'rgb(var(--surface) / <alpha-value>)',
                app: 'rgb(var(--app-bg) / <alpha-value>)',
                // Laranja do CAB, um pouco mais fechado para o texto branco ter contraste de leitura (≥ 4,5:1)
                primary: {
                    50: '#fff5ec', 100: '#ffe8d6', 200: '#fdcfab', 300: '#f9ac78', 400: '#f48d4b',
                    500: '#e7701f', 600: '#c94a0b', 700: '#a93d09', 800: '#873209', 900: '#6c290b', 950: '#3d1405',
                },
            },
            keyframes: {
                fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
                slideUp: { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
            },
            animation: { 'fade-in': 'fadeIn .2s ease-out', 'slide-up': 'slideUp .25s ease-out' },
        },
    },
    plugins: [],
};
