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
            fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'] },
            colors: {
                gray: neutral('gray'),
                slate: neutral('slate'),
                // "ink" = slate fixo (não inverte) — para fundos que devem ser sempre escuros
                ink: { 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617' },
                surface: 'rgb(var(--surface) / <alpha-value>)',
                app: 'rgb(var(--app-bg) / <alpha-value>)',
                // 600 e 700 um tom mais escuros que o laranja padrão do Tailwind: texto branco
                // sobre o botão (e texto laranja sobre branco) passam no contraste mínimo WCAG AA (4,5:1).
                primary: {
                    50: '#fff7ed', 100: '#ffedd5', 200: '#fed7aa', 300: '#fdba74', 400: '#fb923c',
                    500: '#f97316', 600: '#c2410c', 700: '#a83a0d', 800: '#9a3412', 900: '#7c2d12', 950: '#431407',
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
