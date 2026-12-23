import * as pg from 'pg';
import * as pgUtils from 'pg/lib/utils';
import { useUtcDates } from './utc-dates';

const { types } = pg as unknown as {
  types: { getTypeParser(oid: number): (value: string) => Date };
};
const { prepareValue } = pgUtils as unknown as {
  prepareValue: (value: unknown) => string;
};

const TIMESTAMP = 1114;
const TIMESTAMPTZ = 1184;

// comparan contra UTC: en una PC con hora local UTC pasarían aun sin useUtcDates().
describe('useUtcDates', () => {
  beforeAll(() => useUtcDates());

  it('lee las columnas timestamp como UTC', () => {
    const parse = types.getTypeParser(TIMESTAMP);

    expect(parse('2026-12-23 23:28:00.246537').toISOString()).toBe(
      '2026-12-23T23:28:00.246Z',
    );
    // en horario de verano, cuando el desfase con UTC es otro.
    expect(parse('2026-07-13 08:51:34').toISOString()).toBe(
      '2026-07-13T08:51:34.000Z',
    );
  });

  it('escribe las fechas en UTC', () => {
    expect(prepareValue(new Date('2026-12-23T23:28:00.246Z'))).toBe(
      '2026-12-23T23:28:00.246+00:00',
    );
  });

  it('no cambia la lectura de timestamptz', () => {
    const parse = types.getTypeParser(TIMESTAMPTZ);

    expect(parse('2026-12-24 00:28:00+01').toISOString()).toBe(
      '2026-12-23T23:28:00.000Z',
    );
  });
});
