import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: ['react', 'react-dom', 'phaser', 'zustand', '../ui/*', '../scenes/*', '../store/*'],
      }],
      'no-restricted-properties': ['error',
        { object: 'Date', property: 'now', message: 'core must be pure: no Date.now' },
        { object: 'Math', property: 'random', message: 'core must use seeded RNG' },
      ],
    },
  },
);
