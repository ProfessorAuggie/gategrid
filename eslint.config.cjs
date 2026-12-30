const js = require('@eslint/js')
const globals = require('globals')
module.exports = [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  { files: ['src/sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['**/*.cjs', '**/*.mjs'], languageOptions: { globals: globals.node } },
  {
    files: ['src/js/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
    // Classic scripts share globals. TypeScript checks names across files.
    rules: { 'no-undef': 'off', 'no-unused-vars': ['error', { vars: 'local' }] }
  }
]
