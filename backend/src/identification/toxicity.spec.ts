import { checkToxicity, withCheckedToxicity } from './toxicity';

const no = { esToxica: 'no' as const, detalle: 'Es segura.' };
const si = { esToxica: 'si' as const, detalle: 'Irrita la boca.' };

describe('checkToxicity', () => {
  it.each([
    'Lavandula angustifolia',
    'Citrus × limon',
    'Citrus x limon (L.) Osbeck',
    'Mentha spicata',
    'Origanum vulgare',
    'Laurus nobilis',
    'Dracaena trifasciata',
    'Lilium longiflorum',
  ])('%s es tóxica aunque la IA diga que no', (name) => {
    const result = checkToxicity(name, no);

    expect(result.esToxica).toBe('si');
    expect(result.detalle).not.toBe(no.detalle);
  });

  it('si la IA también avisa, queda su explicación', () => {
    expect(checkToxicity('Monstera deliciosa', si)).toEqual(si);
  });

  it('solo dice que no es tóxica si está verificada', () => {
    expect(checkToxicity('Ocimum basilicum', no).esToxica).toBe('no');
    expect(checkToxicity('Rosa chinensis', si).esToxica).toBe('no');
    expect(checkToxicity('Hibiscus rosa-sinensis', no).esToxica).toBe(
      'desconocido',
    );
    expect(checkToxicity('Solanum tuberosum', no).esToxica).toBe('desconocido');
    expect(checkToxicity('', no).esToxica).toBe('desconocido');
  });

  it('con una especie dudosa no la da por segura', () => {
    expect(checkToxicity('Ocimum basilicum', no, true).esToxica).toBe(
      'desconocido',
    );
  });

  it('fuera de la lista, el aviso de la IA queda', () => {
    expect(checkToxicity('Hibiscus rosa-sinensis', si)).toEqual(si);
  });
});

describe('withCheckedToxicity', () => {
  const plant = (nombreCientifico: string) => ({
    nombreCientifico,
    detalles: { planta: { origen: 'x', toxicidad: no } as never },
  });

  it('corrige la planta y sus alternativas sin tocar el original', () => {
    const item = {
      ...plant('Lavandula angustifolia'),
      nivelConfianza: 'alto',
      alternativas: [plant('Mentha spicata'), plant('Rosa')],
    };
    const before = structuredClone(item);
    const result = withCheckedToxicity(item);

    expect(result.detalles).toMatchObject({
      planta: { origen: 'x', toxicidad: { esToxica: 'si' } },
    });
    expect(result.alternativas[0].detalles).toMatchObject({
      planta: { toxicidad: { esToxica: 'si' } },
    });
    expect(item).toEqual(before);
  });

  it('sin ficha de planta no cambia nada', () => {
    const item = {
      nombreCientifico: 'Felis catus',
      nivelConfianza: 'alto',
      alternativas: null,
      detalles: null,
    };

    expect(withCheckedToxicity(item)).toEqual(item);
  });
});
