export default [
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      'no-unused-vars': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
      'no-shadow': 'error',
    },
  },
  { files: ['js/nachtstand.js', 'sw.js'], languageOptions: { sourceType: 'script' } },
];
