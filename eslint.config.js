import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.browser } } },
  {
    // Game code carried over from the single-file version: catch real breakage
    // (undefined names, assignment to imports) without failing on old style.
    files: ['src/**/*.js'],
    rules: {
      'no-unused-vars': 'off',
      'no-empty': 'off',
      'no-useless-assignment': 'off',
      'no-redeclare': 'off',
    },
  },
  { files: ['**/*.ts'], extends: [tseslint.configs.recommended] },
);
