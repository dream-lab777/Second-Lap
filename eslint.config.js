// 오류 자동 검사: 정의하지 않은 이름(실행하면 멈춘다)만 막는다. 모양새 규칙은 두지 않는다
import globals from 'globals';

const rules = { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-const-assign': 'error', 'no-unreachable': 'error', 'no-dupe-else-if': 'error', 'no-dupe-class-members': 'error', 'no-unused-vars': ['warn', { args: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }] };
const languageOptions = { ecmaVersion: 2023, sourceType: 'module' };

export default [
  { ignores: ['dist/', 'node_modules/', 'assets-raw/', 'tmp/', 'public/'] },
  { files: ['src/**/*.js'], languageOptions: { ...languageOptions, globals: globals.browser }, rules },
  // core와 data는 화면 없이도 돌아야 하므로 브라우저 이름을 쓰면 오류다
  { files: ['src/core/**/*.js', 'src/data/**/*.js'], languageOptions: { ...languageOptions, globals: { ...Object.fromEntries(Object.keys(globals.browser).map((k) => [k, 'off'])), console: 'readonly', structuredClone: 'readonly' } }, rules },
  { files: ['tests/**/*.js', 'scripts/**/*.mjs', '*.config.js'], languageOptions: { ...languageOptions, globals: { ...globals.node, document: 'readonly' } }, rules },
];
