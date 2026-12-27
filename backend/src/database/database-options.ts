import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { useUtcDates, UTC_SESSION } from './utc-dates';

// la conexión a Postgres, igual para la app (app.module.ts) y para los comandos de
// migraciones (data-source.ts). `env` lee una variable de entorno.
export function databaseOptions(
  env: (name: string) => string | undefined,
): DataSourceOptions {
  useUtcDates();
  return {
    type: 'postgres',
    host: env('DB_HOST'),
    port: Number(env('DB_PORT')),
    username: env('DB_USERNAME'),
    password: env('DB_PASSWORD'),
    database: env('DB_NAME'),
    entities: [join(__dirname, '..', '**', '*.entity{.ts,.js}')],
    migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
    // las tablas solo cambian con migraciones: con `true`, TypeORM las modifica solo al
    // arrancar y puede borrar columnas con datos.
    synchronize: false,
    extra: UTC_SESSION,
  };
}
