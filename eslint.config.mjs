import js from '@eslint/js';
import globals from 'globals';

const sharedGlobals = {
  ...globals.browser,
  ...globals.node,
  ...globals.es2024,
  // Injected by the Qt WebEngine host when logic.js is embedded. Guarded with
  // `typeof` at the call site, so they are declared globals, not typos.
  QWebChannel: 'readonly',
  qt: 'readonly',
};

const coreRuntimeAndToolingFiles = [
  'col-ui.js',
  'col-3d.js',
  'col-nav.js',
  'col-auth.js',
  'col-router.js',
  'qr-dynamic.js',
  'qube-library.js',
  'qube-studio.js',
  'local_server.js',
  'build.js',
  'scripts/security-check.js',
  'scripts/production-check.js',
  'scripts/seo-check.js',
  'scripts/audit-pages.js',
  'scripts/perf-check.js',
];

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'Traffic/dist/**',
      'Traffic/dist-web/**',
      'Traffic/dist-electron/**',
      'Traffic/assets/**',
      'Terra3D/dist/**',
      '.agents/**',
      '.opencode/**',
      '.codex/**',
      '.superpowers/**',
      'Traffic/.agents/**',
      'Traffic/src/**',
      'traffic-ts/**',
      '**/*.ts',
      '**/*.tsx',
      'react-src/**',
      'Terra3D/**',
      '**/three.js',
      '**/OBJLoader.js',
      'Traffic/libs/**',
      'assets/js/**',
      'supabase.js',
      '**/*.min.js',
      'glass-bundle.js',
      '**/*.jsx',
    ],
  },

  js.configs.recommended,

  {
    files: ['eslint.config.mjs', 'logic.js', 'Traffic/three-shim.js', '**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: sharedGlobals,
    },
  },
  {
    files: ['**/*.js', '**/*.cjs'],
    ignores: ['eslint.config.mjs', 'logic.js', 'Traffic/three-shim.js'],
    languageOptions: {
      globals: sharedGlobals,
      ecmaVersion: 2024,
      sourceType: 'commonjs',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'no-debugger': 'warn',
      'prefer-const': 'warn',
      'no-var': 'warn',
      'eqeqeq': ['warn', 'always', { null: 'ignore' }],
      'curly': ['warn', 'all'],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-fallthrough': 'off',
      'no-cond-assign': 'off',
      'no-useless-assignment': 'warn',
      'no-control-regex': 'off',
      'no-prototype-builtins': 'off',
      'no-dupe-keys': 'warn',
      'no-unused-expressions': 'off',
      'no-undef': 'off',
      'preserve-caught-error': 'off',
    },
  },
  {
    // Strict safety, correctness & anti-pattern gate on all maintained site runtimes & scripts.
    files: coreRuntimeAndToolingFiles,
    rules: {
      'no-debugger': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-caller': 'error',
      'no-with': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
      'no-unsafe-negation': 'error',
      'no-self-assign': 'error',
      'no-compare-neg-zero': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-useless-assignment': 'error',
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrors: 'none',
        ignoreRestSiblings: true,
      }],
      'eqeqeq': ['error', 'always', { null: 'ignore' }],
      'no-alert': 'error',
    },
  },
  {
    // Qube Studio & Library intentionally prompt/confirm user edits in-page until modalized.
    files: ['qube-library.js', 'qube-studio.js'],
    rules: {
      'no-alert': 'off',
    },
  },
  {
    files: ['logic.js'],
    rules: {
      'no-unused-vars': 'off',
      'no-useless-assignment': 'off',
    },
  },
];
