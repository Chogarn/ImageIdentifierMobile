import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database-options';

// solo lo usan los comandos `npm run migration:*`; la app se conecta desde app.module.ts.
// Las variables que ya están definidas le ganan al .env.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource(databaseOptions((name) => process.env[name]));
