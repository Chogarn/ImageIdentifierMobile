import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { databaseOptions, directUrl } from './database-options';
import { ENTITIES, MIGRATIONS } from './entities';

const POOLED =
  'postgresql://ana:p%40ss@ep-uno-123-pooler.eu-central-1.aws.neon.tech/base?sslmode=require';
const env = (values: Record<string, string>) => (name: string) => values[name];

// las clases que exportan los archivos de una carpeta cuyo nombre cumple el patrón.
function exportedClasses(dir: string, pattern: RegExp): unknown[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => pattern.test(file))
    .flatMap((file) =>
      Object.values(
        jest.requireActual<Record<string, unknown>>(join(dir, file)),
      ),
    )
    .filter((value) => typeof value === 'function');
}

describe('databaseOptions', () => {
  it('conoce todas las entidades y migraciones que hay en el proyecto', () => {
    const entities = exportedClasses(join(__dirname, '..'), /\.entity\.ts$/);
    const migrations = exportedClasses(join(__dirname, 'migrations'), /\.ts$/);

    expect(entities.length).toBeGreaterThan(0);
    expect(new Set(ENTITIES)).toEqual(new Set(entities));
    expect(new Set(MIGRATIONS)).toEqual(new Set(migrations));
  });

  it('sin DATABASE_URL usa las variables DB_* y fija la sesión en UTC', () => {
    expect(
      databaseOptions(env({ DB_HOST: 'localhost', DB_PORT: '5433' })),
    ).toMatchObject({
      host: 'localhost',
      port: 5433,
      extra: { options: '-c timezone=UTC' },
    });
  });

  it('con DATABASE_URL exige SSL verificado y no manda `options`', () => {
    const options = databaseOptions(
      env({ DATABASE_URL: POOLED, DB_HOST: 'localhost' }),
    ) as { url: string; host?: string; extra: object };

    expect(new URL(options.url).searchParams.get('sslmode')).toBe(
      'verify-full',
    );
    expect(options.host).toBeUndefined();
    expect(options.extra).not.toHaveProperty('options');
  });

  it('directUrl saca solo el sufijo -pooler del servidor', () => {
    expect(directUrl(POOLED)).toBe(POOLED.replace('-pooler', ''));
    expect(directUrl(directUrl(POOLED))).toBe(directUrl(POOLED));
  });
});
