import { ConfigService } from '@nestjs/config';
import { createSpeciesAi } from '../identification.module';
import { FreeAi } from './free-ai';
import { GeminiAi } from './gemini-ai';

const ENV: Record<string, string> = {
  AI_PROVIDER: 'free',
  PLANTNET_API_KEY: 'clave-secreta',
  CLOUDFLARE_ACCOUNT_ID: 'cuenta',
  CLOUDFLARE_API_TOKEN: 'token',
};
const config = (env: Record<string, string>) =>
  ({ get: (key: string) => env[key] }) as unknown as ConfigService;

const photo = { data: Buffer.from('foto'), mimeType: 'image/jpeg' };

const detallesPlanta = {
  origen: 'x',
  cuidados: {
    riego: 'x',
    luz: 'x',
    temperatura: 'x',
    consejo: 'x',
    diasRiego: 7,
  },
  salud: { estado: 'sana', problema: 'Ninguno', tratamiento: 'Ninguno' },
  toxicidad: { esToxica: 'si', detalle: 'x' },
};
const detallesAnimal = {
  habitat: 'x',
  alimentacion: 'x',
  peligrosidad: { nivel: 'inofensivo', detalle: 'x', queHacer: 'x' },
};

const response = (body: unknown, status = 200) =>
  ({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  }) as Response;
const gemma = (answer: unknown) =>
  response({
    result: {
      choices: [
        {
          message: { content: '```json\n' + JSON.stringify(answer) + '\n```' },
        },
      ],
    },
  });

describe('FreeAi', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  const gemmaPrompts: string[] = [];

  // Pl@ntNet contesta siempre lo mismo; Gemma, una respuesta de la lista por llamada.
  const mockServices = (plantNet: () => Response, gemmaAnswers: unknown[]) => {
    const pending = [...gemmaAnswers];
    fetchMock.mockImplementation((url, init) => {
      if ((url as string).includes('plantnet')) {
        return Promise.resolve(plantNet());
      }
      gemmaPrompts.push(init?.body as string);
      return Promise.resolve(gemma(pending.shift()));
    });
  };

  beforeEach(() => {
    fetchMock.mockReset();
    gemmaPrompts.length = 0;
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterAll(() => jest.restoreAllMocks());

  it('en una planta, la especie la decide Pl@ntNet y no Gemma', async () => {
    mockServices(
      () =>
        response({
          results: [
            {
              score: 0.77,
              species: {
                scientificNameWithoutAuthor: 'Ipomoea pes-caprae',
                commonNames: ['Batatilla'],
                family: { scientificNameWithoutAuthor: 'Convolvulaceae' },
              },
            },
            {
              score: 0.03,
              species: { scientificNameWithoutAuthor: 'Ipomoea asarifolia' },
            },
          ],
        }),
      [
        {
          tipo: 'planta',
          especies: [
            {
              nombreCientifico: 'Monstera deliciosa',
              nombreComun: 'Costilla de Adán',
            },
          ],
        },
        {
          nombreComun: 'Batatilla de mar',
          familia: 'Otra',
          descripcion: 'x',
          detallesPlanta,
          alternativas: [
            {
              nombreCientifico: 'Ipomoea asarifolia',
              nombreComun: 'Boniatillo',
              diferencia: 'Hojas más chicas.',
            },
          ],
        },
      ],
    );

    await expect(new FreeAi(config(ENV)).identify(photo)).resolves.toEqual({
      tipo: 'planta',
      nombreComun: 'Batatilla de mar',
      nombreCientifico: 'Ipomoea pes-caprae',
      familia: 'Convolvulaceae',
      descripcion: 'x',
      detallesPlanta,
      detallesAnimal: undefined,
      probabilidad: 77,
      nivelConfianza: 'alto',
      fuente: 'plantnet',
      alternativas: [
        {
          nombreCientifico: 'Ipomoea asarifolia',
          nombreComun: 'Boniatillo',
          probabilidad: 3,
          diferencia: 'Hojas más chicas.',
        },
      ],
    });
    // la ficha se pide para la especie de Pl@ntNet.
    expect(gemmaPrompts[1]).toContain('Ipomoea pes-caprae');
    expect(gemmaPrompts[1]).not.toContain('Monstera deliciosa (');
  });

  it('no repite el nombre común entre la principal y las alternativas', async () => {
    const especie = (nombre: string, commonNames?: string[]) => ({
      score: 0.4,
      species: { scientificNameWithoutAuthor: nombre, commonNames },
    });
    const alternativa = (nombreCientifico: string) => ({
      nombreCientifico,
      nombreComun: 'costilla de adan ',
      diferencia: 'x',
    });
    mockServices(
      () =>
        response({
          results: [
            especie('Monstera deliciosa'),
            especie('Monstera adansonii', [
              'Costilla de Adán',
              'Monstera mono',
            ]),
            especie('Philodendron bipinnatifidum'),
          ],
        }),
      [
        { tipo: 'planta', especies: [] },
        {
          nombreComun: 'Costilla de Adán',
          familia: 'Araceae',
          descripcion: 'x',
          detallesPlanta,
          alternativas: [
            alternativa('Monstera adansonii'),
            alternativa('Philodendron bipinnatifidum'),
          ],
        },
      ],
    );

    await expect(
      new FreeAi(config(ENV)).identify(photo),
    ).resolves.toMatchObject({
      nombreComun: 'Costilla de Adán',
      alternativas: [
        { nombreComun: 'Monstera mono' },
        { nombreComun: 'Philodendron bipinnatifidum' },
      ],
    });
  });

  const hornero = {
    tipo: 'animal',
    especies: [
      {
        nombreCientifico: 'Furnarius rufus',
        nombreComun: 'Hornero',
      },
      { nombreCientifico: 'Especie inventada', nombreComun: 'Nada' },
    ],
  };

  it.each([
    [0.5, 'alto'],
    [0.37, 'medio'],
    [0.22, 'bajo'],
  ])('con %d de Pl@ntNet la confianza es %s', async (score, nivelConfianza) => {
    const nombreCientifico = 'Lavandula angustifolia';
    mockServices(
      () =>
        response({
          results: [
            {
              score,
              species: { scientificNameWithoutAuthor: nombreCientifico },
            },
          ],
        }),
      [
        {
          tipo: 'planta',
          especies: [{ nombreCientifico, nombreComun: 'Lavanda' }],
        },
        {
          nombreComun: 'Lavanda',
          familia: 'Lamiaceae',
          descripcion: 'x',
          detallesPlanta,
          alternativas: [],
        },
      ],
    );
    await expect(
      new FreeAi(config(ENV)).identify(photo),
    ).resolves.toMatchObject({ nivelConfianza });
  });

  it('con IDENTIFY_ANIMALS=true usa la especie de Gemma y no muestra porcentaje ni alternativas', async () => {
    mockServices(
      () => response({}, 404),
      [
        hornero,
        {
          nombreComun: 'Hornero',
          familia: 'Furnariidae',
          descripcion: 'x',
          detallesAnimal,
          alternativas: [],
        },
      ],
    );

    await expect(
      new FreeAi(config({ ...ENV, IDENTIFY_ANIMALS: 'true' })).identify(photo),
    ).resolves.toMatchObject({
      fuente: null,
      tipo: 'animal',
      nombreCientifico: 'Furnarius rufus',
      probabilidad: null,
      nivelConfianza: 'medio',
      alternativas: [],
    });
  });

  it('si la app es solo de plantas, un animal sale como desconocido, sin pedir la ficha', async () => {
    mockServices(() => response({}, 404), [hornero]);

    await expect(
      new FreeAi(config(ENV)).identify(photo),
    ).resolves.toMatchObject({ tipo: 'desconocido' });
    expect(gemmaPrompts).toHaveLength(1);
  });

  it('si Gemma manda un formato incompleto, reintenta una sola vez', async () => {
    const incompleto = { estado: 'sana' };
    mockServices(() => response({}, 404), [incompleto, incompleto, incompleto]);

    await expect(
      new FreeAi(config(ENV)).diagnose(
        { nombreComun: 'x', nombreCientifico: 'y' },
        photo,
      ),
    ).rejects.toThrow('formato');
    expect(gemmaPrompts).toHaveLength(2);
  });

  it('si Pl@ntNet falla, sigue con Gemma y no escribe la clave en los logs', async () => {
    mockServices(
      () => response({}, 500),
      [{ tipo: 'desconocido', especies: [] }],
    );

    await expect(
      new FreeAi(config(ENV)).identify(photo),
    ).resolves.toMatchObject({ tipo: 'desconocido' });
    expect(
      JSON.stringify((console.error as jest.Mock).mock.calls),
    ).not.toContain('clave-secreta');
  });

  describe('createSpeciesAi', () => {
    it('elige según AI_PROVIDER, y Pl@ntNet + Gemma si no dice nada', () => {
      expect(createSpeciesAi(config(ENV))).toBeInstanceOf(FreeAi);
      expect(
        createSpeciesAi(config({ ...ENV, AI_PROVIDER: '' })),
      ).toBeInstanceOf(FreeAi);
      expect(
        createSpeciesAi(config({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'x' })),
      ).toBeInstanceOf(GeminiAi);
    });

    it('no arranca si falta una clave o el valor no existe', () => {
      expect(() => createSpeciesAi(config({ AI_PROVIDER: 'free' }))).toThrow(
        'PLANTNET_API_KEY',
      );
      expect(() => createSpeciesAi(config({ AI_PROVIDER: 'groq' }))).toThrow(
        'groq',
      );
    });
  });
});
