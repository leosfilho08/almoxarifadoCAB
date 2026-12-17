/**
 * Gera src/dark-overrides.css — ajustes do TEMA ESCURO para as classes coloridas
 * (fundos claros de alerta/badge, bordas e textos escuros) usadas nas telas.
 *
 * Os neutros (gray/slate) já invertem via variáveis CSS; aqui tratamos as cores
 * (red, amber, emerald, sky, indigo, primary...) de forma consistente:
 *   bg-*-50/100/200   → véu translúcido da cor (legível sobre fundo escuro)
 *   text-*-600..950   → tons claros da mesma cor
 *   border-*-100..300 → borda translúcida
 * Roda automaticamente antes do build (npm run build).
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const colors = require('tailwindcss/colors');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const src = path.join(root, 'src');

const FAM_BASE = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
const palette = { ...Object.fromEntries(FAM_BASE.map((f) => [f, colors[f]])), primary: { 50: '#fff5ec', 100: '#ffe8d6', 200: '#fdcfab', 300: '#f9ac78', 400: '#f48d4b', 500: '#e7701f', 600: '#c94a0b', 700: '#a93d09', 800: '#873209', 900: '#6c290b', 950: '#3d1405' } };
const FAMILIES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose', 'primary'];

const rgb = (hex) => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' '); };
const rgba = (fam, shade, a) => `rgb(${rgb(palette[fam][shade])} / ${a.toFixed(2)})`;

const files = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(tsx?|jsx?)$/.test(e.name)) files.push(p);
});
walk(src);

const re = new RegExp(`(?<![\\w-])(?:(hover|group-hover|focus|active):)?(!)?(bg|text|border|ring|from|to|via)-(${FAMILIES.join('|')})-(50|100|200|300|600|700|800|900|950)(?:\\/(\\d{1,3}))?(?![\\w-])`, 'g');
const tokens = new Map();
for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(re)) tokens.set(m[0], m);
}

const esc = (s) => s.replace(/([!:/.[\]])/g, '\\$1');
const rules = [];
for (const [token, m] of tokens) {
    const [, variant, important, prop, fam, shadeStr, opacity] = m;
    const shade = Number(shadeStr);
    const op = opacity ? Number(opacity) / 100 : 1;
    let decl = null;
    if (prop === 'bg' && shade <= 300) decl = `background-color:${rgba(fam, 500, Math.max(0.05, ({ 50: 0.1, 100: 0.16, 200: 0.24, 300: 0.32 })[shade] * op))}`;
    else if (prop === 'text' && shade >= 600) decl = `color:${palette[fam][shade === 600 ? 400 : shade === 700 ? 300 : 200]}`;
    else if (prop === 'border' && shade <= 300) decl = `border-color:${rgba(fam, 500, ({ 50: 0.18, 100: 0.24, 200: 0.32, 300: 0.45 })[shade] * op)}`;
    else if (prop === 'ring' && shade <= 300) decl = `--tw-ring-color:${rgba(fam, 500, 0.35)}`;
    else if ((prop === 'from' || prop === 'to' || prop === 'via') && shade <= 200) {
        const c = rgba(fam, 500, ({ 50: 0.08, 100: 0.12, 200: 0.18 })[shade] * op);
        decl = prop === 'from' ? `--tw-gradient-from:${c} var(--tw-gradient-from-position);--tw-gradient-to:transparent var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to)`
            : prop === 'to' ? `--tw-gradient-to:${c} var(--tw-gradient-to-position)` : null;
    }
    if (!decl) continue;
    const cls = `.${esc(token)}`;
    const sel = variant === 'group-hover' ? `.dark .group:hover ${cls}`
        : variant ? `.dark ${cls}:${variant}` : `.dark ${cls}`;
    rules.push(`${sel}{${important ? decl.split(';').map((d) => `${d} !important`).join(';') : decl}}`);
}

// Superfícies brancas com variantes/opacidade e gradientes para branco
const extra = [
    '.dark .hover\\:bg-white:hover{background-color:rgb(var(--gray-100))}',
    '.dark .bg-white\\/50,.dark .bg-white\\/60,.dark .bg-white\\/80,.dark .bg-white\\/90{background-color:rgb(var(--surface) / .92)}',
    '.dark .\\!bg-white{background-color:rgb(var(--surface)) !important}',
    '.dark .hover\\:\\!bg-slate-50:hover{background-color:rgb(var(--gray-100)) !important}',
    '.dark .bg-white\\/70,.dark .bg-white\\/75,.dark .bg-white\\/95{background-color:rgb(var(--surface) / .85)}',
    '.dark .bg-white\\/5{background-color:rgb(255 255 255 / .04)}',
    '.dark .to-white{--tw-gradient-to:rgb(var(--surface)) var(--tw-gradient-to-position)}',
    '.dark .from-white{--tw-gradient-from:rgb(var(--surface)) var(--tw-gradient-from-position);--tw-gradient-to:transparent var(--tw-gradient-to-position);--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to)}',
    '.dark .border-white{border-color:rgb(var(--gray-200))}',
    '.dark .placeholder\\:text-gray-400::placeholder{color:rgb(var(--gray-400))}',
    // Documentos em "papel" sempre claros
    '.dark .paper [class*="bg-"]:not(.bg-black){background-color:transparent}',
];

const header = '/* ARQUIVO GERADO por scripts/gen-dark-overrides.mjs — não editar manualmente */\n';
fs.writeFileSync(path.join(src, 'dark-overrides.css'), header + [...rules.sort(), ...extra].join('\n') + '\n');
console.log(`dark-overrides.css: ${rules.length} regras de cor + ${extra.length} extras (${files.length} arquivos analisados)`);
