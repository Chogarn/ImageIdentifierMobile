import type { DataSourceOptions } from 'typeorm';
import { ENTITIES, MIGRATIONS } from './entities';
import { useUtcDates, UTC_SESSION } from './utc-dates';

type Env = (name: string) => string | undefined;

// la conexión a Postgres, igual para la app (app.module.ts) y para los comandos de
// migraciones (data-source.ts). `env` lee una variable de entorno.
export function databaseOptions(env: Env): DataSourceOptions {
  useUtcDates();
  return {
    type: 'postgres',
    ...connection(env),
    entities: ENTITIES,
    migrations: MIGRATIONS,
    // las tablas solo cambian con migraciones: con `true`, TypeORM las modifica solo al
    // arrancar y puede borrar columnas con datos.
    synchronize: false,
  };
}

function connection(env: Env) {
  const url = env('DATABASE_URL');
  if (url) {
    return {
      url: withVerifiedSsl(url),
      extra: {
        // en Vercel puede haber varias copias del backend a la vez: cada una abre pocas
        // conexiones y suelta rápido las que no usa.
        max: 4,
        idleTimeoutMillis: 5_000,
        connectionTimeoutMillis: 15_000,
        // sin UTC_SESSION: la dirección con pool de Neon puede rechazar `options`.
        // La base tiene que estar en UTC (`SHOW timezone`): de eso depende el tope diario.
      },
    };
  }

  return {
    host: env('DB_HOST'),
    port: Number(env('DB_PORT')),
    username: env('DB_USERNAME'),
    password: env('DB_PASSWORD'),
    database: env('DB_NAME'),
    extra: UTC_SESSION,
  };
}

// conexión cifrada y comprobando el certificado, diga lo que diga la dirección.
function withVerifiedSsl(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('sslmode', 'verify-full');
  return parsed.toString();
}

// Neon da dos direcciones: con pool (`-pooler`, para la app) y directa. Las migraciones
// necesitan la directa, que es la misma sin ese sufijo.
export function directUrl(url: string): string {
  const parsed = new URL(url);
  parsed.hostname = parsed.hostname.replace(/^([^.]+)-pooler\./, '$1.');
  return parsed.toString();
}
