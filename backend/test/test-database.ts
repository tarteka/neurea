/** Evita que las pruebas toquen por error la base de desarrollo. */
export function testDatabaseUrl(): string {
  const value = process.env['TEST_DATABASE_URL'];
  if (!value) throw new Error('Falta TEST_DATABASE_URL (ejecuta "pnpm run setup").');
  if (!/^\/[a-z0-9_]+_test$/.test(new URL(value).pathname)) {
    throw new Error('El nombre de la base de pruebas debe acabar en "_test".');
  }
  return value;
}
