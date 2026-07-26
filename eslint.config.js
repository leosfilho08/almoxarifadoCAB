import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'backend'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // Só as duas regras clássicas e estáveis do react-hooks. O preset
      // "recommended" da v7 inclui regras novas orientadas ao React Compiler
      // (set-state-in-effect, static-components, purity, immutability) que
      // reprovam padrões já usados em todo o código existente (ex: resetar
      // estado de formulário num useEffect ao trocar o item sendo editado) —
      // corrigir isso é um refactor, não faz parte de "adicionar lint".
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // Padrão comum e idiomático no código (Provider + hook no mesmo
      // arquivo, ex: context/AuthContext.tsx) — só afeta a experiência de
      // Fast Refresh em dev, não é um bug. Mantido como aviso, não erro.
      'react-refresh/only-export-components': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  prettierConfig,
);
