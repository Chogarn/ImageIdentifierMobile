import type {
  DetallesPlanta,
  IdentificationDetalles,
} from './identification-detalles';

// La IA daba por seguras plantas que no lo son: el 2026-12-29 dijo "no es tóxica" de 5 de
// 21 que ASPCA lista como tóxicas para perros o gatos (lavanda, limonero, menta, orégano y
// laurel), y pedírselo mejor no alcanzó. Por eso esta lista le gana a la IA, y lo que no
// está acá nunca se muestra como "no es tóxica".
//
// Cada planta se leyó en su página de ASPCA el 2026-12-29:
// https://www.aspca.org/pet-care/aspca-poison-control/toxic-and-non-toxic-plants
// Para agregar una hay que leer su página: no completar de memoria ni con la IA. Una sola
// palabra es el género entero. Las tóxicas pueden ir así, porque avisar de más no hace
// daño; las no tóxicas, solo si la página habla de todo el género.
const list = (names: string) =>
  new Set(names.split(',').map((name) => name.trim()));

const TOXIC = list(`
  allium, aloe, aloysia citrodora, aloysia triphylla, amaryllis, anthemis, anthurium,
  artemisia dracunculus, asparagus aethiopicus, asparagus densiflorus, begonia, buxus,
  caladium, cannabis, chamaemelum nobile, chrysanthemum, citrus, clematis, convallaria,
  cordyline, crassula argentea, crassula ovata, cycas, cyclamen, dahlia, delphinium,
  dianthus, dieffenbachia, digitalis, dracaena, epipremnum, euphorbia pulcherrima, ficus,
  gardenia, gladiolus, hedera, helleborus, heptapleurum, hippeastrum, hyacinthus,
  hydrangea, hypericum, ilex, ipomoea, iris, kalanchoe, lantana, laurus, lavandula,
  ligustrum, lobelia, lycopersicon, malus, melia, mentha, monstera, narcissus, nerium,
  origanum, paeonia, pelargonium, petroselinum, philodendron, primula, prunus, ranunculus,
  rhododendron, ricinus, sansevieria, schefflera, solanum lycopersicum, spathiphyllum,
  taxus, tradescantia, tulipa, wisteria, yucca, zamia, zantedeschia
`);

const TOXIC_TO_CATS = list('lilium, hemerocallis');

const NOT_TOXIC = list(`
  anethum graveolens, aspidistra elatior, beaucarnea recurvata, calathea,
  camellia japonica, chamaedorea elegans, chlorophytum comosum, chrysalidocarpus lutescens,
  coriandrum sativum, dypsis lutescens, echeveria elegans, gerbera jamesonii,
  goeppertia insignis, haworthia, hibiscus syriacus, hypoestes phyllostachya, jasminum,
  lagerstroemia indica, magnolia stellata, nephrolepis exaltata, ocimum basilicum,
  pachira aquatica, peperomia obtusifolia, petunia, phalaenopsis, phyllostachys aurea,
  plectranthus australis, plectranthus verticillatus, rosa, rosmarinus officinalis,
  saintpaulia, salvia officinalis, salvia rosmarinus, schlumbergera bridgesii,
  sedum morganianum, streptocarpus ionanthus, thymus vulgaris, tropaeolum majus, zinnia
`);

type Toxicidad = DetallesPlanta['toxicidad'];

const TOXIC_TEXT =
  'Puede hacerles mal a perros y gatos: ASPCA la lista como tóxica, a ella o a una pariente muy cercana. Mantenela fuera de su alcance.';
const CATS_TEXT =
  'Es peligrosa para los gatos, según ASPCA. Mantenela fuera de su alcance y, si comió algo, llamá ya al veterinario.';
const NOT_TOXIC_TEXT =
  'ASPCA no la considera tóxica para perros ni gatos. Igual, comer cualquier planta puede caerles mal.';
const UNKNOWN_TEXT =
  'No tenemos este dato confirmado. Por las dudas, mantenela lejos de niños y mascotas.';

// "Citrus × limon (L.) Osbeck" → ["citrus", "citrus limon"]
function lookupNames(scientificName: string): string[] {
  const [genus = '', epithet] = scientificName
    .toLowerCase()
    .replace(/×/g, ' ')
    .split(/\s+/)
    .filter((word) => word && word !== 'x');
  return epithet ? [genus, `${genus} ${epithet}`] : [genus];
}

export function checkToxicity(
  scientificName: string,
  fromAi: Toxicidad,
  // con una especie dudosa no se puede decir que la planta es segura.
  unsure = false,
): Toxicidad {
  const names = lookupNames(scientificName);
  const isIn = (plants: Set<string>) => names.some((name) => plants.has(name));

  if (isIn(TOXIC_TO_CATS)) return { esToxica: 'si', detalle: CATS_TEXT };
  if (isIn(TOXIC)) {
    // si la IA también avisó, su texto explica mejor qué provoca.
    return fromAi.esToxica === 'si'
      ? fromAi
      : { esToxica: 'si', detalle: TOXIC_TEXT };
  }
  if (isIn(NOT_TOXIC) && !unsure) {
    return { esToxica: 'no', detalle: NOT_TOXIC_TEXT };
  }
  return fromAi.esToxica === 'si'
    ? fromAi
    : { esToxica: 'desconocido', detalle: UNKNOWN_TEXT };
}

interface WithFicha {
  nombreCientifico: string;
  detalles?: IdentificationDetalles | null;
}

function checkFicha<T extends WithFicha>(item: T, unsure: boolean): T {
  const planta = item.detalles?.planta;
  if (!planta?.toxicidad) return item;
  const toxicidad = checkToxicity(
    item.nombreCientifico,
    planta.toxicidad,
    unsure,
  );
  return {
    ...item,
    detalles: { ...item.detalles, planta: { ...planta, toxicidad } },
  };
}

// la identificación como la ve la app. Se corrige al entregarla y no al guardarla, así vale
// también para las plantas ya guardadas y para lo que se agregue después a la lista.
export function withCheckedToxicity<
  T extends WithFicha & {
    nivelConfianza: string;
    alternativas: WithFicha[] | null;
  },
>(item: T): T {
  const unsure = item.nivelConfianza === 'bajo';
  return {
    ...checkFicha(item, unsure),
    alternativas:
      item.alternativas?.map((other) => checkFicha(other, unsure)) ?? null,
  };
}
