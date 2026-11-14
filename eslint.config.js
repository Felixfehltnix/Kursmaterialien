import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Nur die Projektordner prüfen – alles andere (Build-Ausgabe, Altbestand) ignorieren.
    ignores: ['**/*', '!server/**', '!client/**', '!shared/**', '!test/**', '!scripts/**', '!*.js', '!*.mjs'],
  },
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        window: 'readonly',
        document: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
