import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions, directUrl } from './database-options';

// solo lo usan las migraciones (`npm run migration:*` y deploy-migrations.ts); la app se
// conecta desde app.module.ts. Las variables que ya están definidas le ganan al .env.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource(
  databaseOptions((name) => {
    const value = process.env[name];
    return name === 'DATABASE_URL' && value ? directUrl(value) : value;
  }),
);
