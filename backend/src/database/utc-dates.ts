import * as pg from 'pg';

// `pg` no trae tipos: acá van solo las dos cosas que se usan.
const { defaults, types } = pg as unknown as {
  defaults: { parseInputDatesAsUTC: boolean };
  types: {
    builtins: { TIMESTAMP: number };
    setTypeParser(oid: number, parser: (value: string) => Date): void;
  };
};

// Las columnas createdAt y deletedAt son `timestamp` sin zona horaria: Postgres las llena
// en UTC, pero `pg` las lee y escribe como hora local de la PC, y las fechas quedan corridas.
// Esto hace que `pg` las trate como UTC en los dos sentidos. Se arregla acá y no pasando las
// columnas a `timestamptz` porque la migración que genera TypeORM para eso las borra y las
// vuelve a crear, perdiendo todas las fechas. Las `timestamptz` no cambian.
export function useUtcDates(): void {
  types.setTypeParser(
    types.builtins.TIMESTAMP,
    (value) => new Date(`${value.replace(' ', 'T')}Z`),
  );
  defaults.parseInputDatesAsUTC = true;
}

// fija la zona horaria de la conexión, para que now() llene esas columnas en UTC
// aunque el servidor de Postgres esté configurado con otra zona.
export const UTC_SESSION = { options: '-c timezone=UTC' };
