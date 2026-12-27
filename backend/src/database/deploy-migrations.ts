import dataSource from './data-source';

// Vercel lo corre después de compilar (`buildCommand` en vercel.json). Si una migración
// falla, el proceso termina con error y esa versión no se publica.
async function deployMigrations() {
  // las versiones de prueba no tocan la base real.
  if (process.env.VERCEL_ENV !== 'production') {
    console.log('No es producción: no se aplican migraciones.');
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('Falta DATABASE_URL');
  }

  await dataSource.initialize();
  try {
    const applied = await dataSource.runMigrations();
    console.log(`Migraciones aplicadas: ${applied.length}`);
  } finally {
    await dataSource.destroy();
  }
}

deployMigrations().catch((error) => {
  console.error('No se pudieron aplicar las migraciones:', error);
  process.exitCode = 1;
});
