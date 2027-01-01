import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/modules/*/infrastructure/*.schema.ts',
  out: './drizzle',
  // Las tablas fedify_* las gestiona Fedify.
  tablesFilter: ['!fedify_*'],
  strict: true,
});
