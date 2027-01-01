import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist', 'drizzle']),
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // Fastify distingue plugins y manejadores async aunque no usen await.
    files: ['**/*.ts'],
    rules: { '@typescript-eslint/require-await': 'off' },
  },
  {
    // Las capas internas no conocen la infraestructura.
    files: ['src/modules/*/{domain,application}/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'fastify',
                '@fastify/*',
                'drizzle-orm',
                'drizzle-orm/*',
                '@fedify/*',
                'postgres',
                '**/infrastructure/**',
                '**/http/**',
              ],
              message: 'domain y application no dependen de la infraestructura.',
            },
          ],
        },
      ],
    },
  },
]);
