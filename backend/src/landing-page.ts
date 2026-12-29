// La página pública para compartir la app. Las fotos, el estilo y el script están en public/landing.
const SITE_URL = 'https://plant-identifier-two-gules.vercel.app';
const REPO_URL = 'https://github.com/Chogarn/PlantIdentifier';
// siempre baja la última versión publicada en GitHub, si el archivo se sube con este mismo nombre.
export const DOWNLOAD_URL = `${REPO_URL}/releases/latest/download/plant-identifier.apk`;
const APK_SIZE = '74 MB';

const ASSETS = '/landing';
const CALENDAR_DAYS = 14;

interface Plant {
  id: string;
  name: string;
  scientificName: string;
  photo: { width: number; height: number; alt: string };
  waterEveryDays: number;
  care: Record<string, string>;
}

// datos de fichas reales de la app. La primera es la que se ve al abrir la página. Si cambia una planta, ajustar también landing.js.
const PLANTS: Plant[] = [
  {
    id: 'monstera',
    name: 'Costilla de Adán',
    scientificName: 'Monstera deliciosa',
    photo: { width: 1100, height: 1466, alt: 'Costilla de Adán' },
    waterEveryDays: 7,
    care: {
      Luz: 'Brillante, sin sol directo',
      Cuidado: 'Tóxica si la comen niños o mascotas',
    },
  },
  {
    id: 'hibisco',
    name: 'Hibisco',
    scientificName: 'Hibiscus rosa-sinensis',
    photo: { width: 1280, height: 960, alt: 'Flor de hibisco' },
    waterEveryDays: 2,
    care: { Luz: 'Sol directo, al menos 6 horas' },
  },
  {
    id: 'lavanda',
    name: 'Lavanda',
    scientificName: 'Lavandula angustifolia',
    photo: { width: 1280, height: 1024, alt: 'Campo de lavanda' },
    waterEveryDays: 10,
    care: { Luz: 'Pleno sol' },
  },
];

const photosHtml = PLANTS.map(
  ({ id, photo }, i) =>
    `<img class="foto${i === 0 ? ' ve' : ''}" data-p="${id}" src="${ASSETS}/${id}.webp" width="${photo.width}" height="${photo.height}" alt="${photo.alt}" fetchpriority="${i === 0 ? 'high' : 'low'}">`,
).join('\n    ');

const buttonsHtml = PLANTS.map(
  ({ id, name }, i) =>
    `<button type="button" data-p="${id}" aria-label="${name}" aria-pressed="${i === 0}"><img src="${ASSETS}/mini-${id}.webp" alt=""></button>`,
).join('\n      ');

const cardsHtml = PLANTS.map((plant, i) => {
  const rows = Object.entries({
    Riego: `Cada ${plant.waterEveryDays} días`,
    ...plant.care,
  })
    .map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`)
    .join('');
  return `<div data-p="${plant.id}"${i === 0 ? '' : ' hidden'}>
        <p class="nombre">${plant.name}</p>
        <p class="cientifico">${plant.scientificName}</p>
        <dl>${rows}</dl>
      </div>`;
}).join('\n      ');

function calendarHtml(): string {
  const days = Array.from({ length: CALENDAR_DAYS }, (_, day) => day);
  const drop =
    '<svg viewBox="0 0 24 30"><path d="M12 0C12 0 1 12 1 19a11 11 0 0 0 22 0C23 12 12 0 12 0Z"/></svg>';
  const header = days
    .map((day) =>
      day === 0
        ? '<span class="dia hoy" aria-hidden="true">Hoy</span>'
        : `<span class="dia" aria-hidden="true">${day + 1}</span>`,
    )
    .join('');
  // para lectores de pantalla alcanza con "Cada N días": las casillas solo lo dibujan.
  const rows = [...PLANTS]
    .sort((a, b) => a.waterEveryDays - b.waterEveryDays)
    .map(({ id, name, waterEveryDays }) => {
      const cells = days
        .map((day) => {
          const edge =
            day === 0 ? ' ini' : day === CALENDAR_DAYS - 1 ? ' fin' : '';
          const mark = day % waterEveryDays === 0 ? drop : '<i></i>';
          return `<div class="casilla${edge}" aria-hidden="true">${mark}</div>`;
        })
        .join('');
      return `<div class="planta"><img src="${ASSETS}/mini-${id}.webp" alt=""><div><b>${name}</b><span>Cada ${waterEveryDays} días</span></div></div>${cells}`;
    })
    .join('\n    ');
  return `<span class="vacio"></span>${header}\n    ${rows}`;
}

const DESCRIPTION =
  'Sacale una foto a una planta y te dice el nombre y cómo cuidarla. Gratis, para Android.';

const PAGE = `<!doctype html>
<html lang="es" data-planta="${PLANTS[0].id}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Plant Identifier: ¿qué planta es esa?</title>
<meta name="description" content="${DESCRIPTION}">
<meta property="og:type" content="website">
<meta property="og:title" content="Plant Identifier: ¿qué planta es esa?">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:url" content="${SITE_URL}/">
<meta property="og:image" content="${SITE_URL}${ASSETS}/compartir.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="900">
<link rel="icon" type="image/svg+xml" href="${ASSETS}/icono.svg">
<link rel="preload" href="${ASSETS}/gabarito.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${ASSETS}/landing.css">
<script src="${ASSETS}/landing.js" defer></script>
</head>
<body>
<header class="portada tema">
  <div class="dicho">
    <p class="marca">Plant Identifier</p>
    <div class="centro">
      <h1>¿Qué planta es esa?</h1>
      <p class="bajada">Sacale una foto. Plant Identifier te dice el nombre y cómo cuidarla.</p>
      <a class="boton" href="${DOWNLOAD_URL}">Descargar para Android</a>
      <p class="dato">Gratis, para Android 7 o posterior. Pesa ${APK_SIZE}. <a href="#instalar">Cómo instalarla</a></p>
    </div>
  </div>
  <div class="escena" id="escena">
    ${photosHtml}
    <div class="visor" id="visor"></div>
    <div class="elegir" role="group" aria-label="Probar con otra planta">
      ${buttonsHtml}
    </div>
    <div class="ficha" id="ficha" aria-live="polite">
      ${cardsHtml}
    </div>
  </div>
</header>
<main>
<section class="enferma">
  <img src="${ASSETS}/hoja.webp" width="1280" height="960" loading="lazy" alt="Hoja amarilla con manchas marrones">
  <div class="velo"></div>
  <div class="ancho"><div class="texto">
    <h2>¿Manchas raras en las hojas?</h2>
    <p>Sacá una foto de cerca y la app te da una causa probable y qué hacer.</p>
    <div class="respuesta"><h3>Probablemente sean hongos</h3><p>Retirá las hojas más afectadas. Si el problema sigue, usá un fungicida preventivo.</p></div>
  </div></div>
</section>
<section class="riego ancho">
  <div class="cabeza">
    <h2>Cada planta tiene su ritmo</h2>
    <p>Agregá las que tenés en casa. La app te sugiere cada cuánto regarlas y el celular te avisa cuando toca.</p>
  </div>
  <div class="dias">
    ${calendarHtml()}
  </div>
</section>
<section class="guardar tema"><div class="ancho">
  <div>
    <h2>Tus hallazgos quedan guardados</h2>
    <p>Buscalos por nombre, sumales notas y marcá tus favoritas. Si das permiso de ubicación, también los ves en el mapa.</p>
  </div>
  <div class="abanico">
    <img src="${ASSETS}/mapa.webp" width="540" height="1212" loading="lazy" alt="Mapa con plantas encontradas">
    <img src="${ASSETS}/ficha.webp" width="540" height="1212" loading="lazy" alt="Ficha de una costilla de Adán">
    <img src="${ASSETS}/coleccion.webp" width="540" height="1212" loading="lazy" alt="Colección con cuatro plantas">
  </div>
</div></section>
<section class="instalar" id="instalar"><div class="ancho">
  <div>
    <h2>Instalala en tres pasos</h2>
    <ol>
      <li><h3>Descargá la app</h3><p>Tocá el botón de descarga desde tu celular Android.</p></li>
      <li><h3>Abrí el archivo</h3><p>Si Android te lo pide, permití que tu navegador instale aplicaciones.</p></li>
      <li><h3>Creá tu cuenta</h3><p>Te llega un código por correo para confirmarla.</p></li>
    </ol>
    <p class="nota">Android puede mostrar una advertencia porque la app no está en Google Play. Después de instalarla, podés quitarle el permiso al navegador.</p>
  </div>
  <div class="qr tema"><img src="${ASSETS}/qr.svg" width="246" height="246" alt="Código QR de esta página"><p>Apuntá la cámara de tu celular para abrir esta página</p></div>
  <a class="boton solo-cel" href="${DOWNLOAD_URL}">Descargar para Android</a>
</div></section>
<section class="saber"><div class="ancho">
  <div><h3>Puede equivocarse</h3><p>No comas una planta ni la des por inofensiva por lo que diga la app.</p></div>
  <div><h3>Hay un límite por día</h3><p>Funciona con servicios gratuitos que tienen un cupo diario.</p></div>
  <div><h3>Solo para Android</h3><p>Por ahora no hay versión para iPhone.</p></div>
</div></section>
</main>
<footer><div class="ancho">
  <nav><a href="/privacidad">Privacidad</a><a href="${REPO_URL}">Código en GitHub</a><a href="https://my.plantnet.org/">Especies identificadas con Pl@ntNet</a></nav>
  <p>Fotos de Wikimedia Commons, recortadas: <a href="https://commons.wikimedia.org/wiki/File:Monstera_deliciosa_at_Accademia_del_Bello_%28Elba%29.jpg">costilla de Adán</a> de Westernelba (CC0); <a href="https://commons.wikimedia.org/wiki/File:Lavandula_angustifolia_%28English_lavender%29_%28SaatPilot%29.jpg">lavanda</a> de Steffen Bauer (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>); <a href="https://commons.wikimedia.org/wiki/File:Starr_080716-9289_Hibiscus_rosa-sinensis.jpg">hibisco</a> (<a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>) y <a href="https://commons.wikimedia.org/wiki/File:Starr-190305-0249-Ipomoea_pes_caprae_subsp_brasiliensis-with_Cercospora_Leaf_Spot_on_leaves-Waihee_Coastal_Preserve-Maui_%2848296061741%29.jpg">hoja amarilla</a> (<a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>) de Forest &amp; Kim Starr.</p>
  <p>Mapa: © colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</p>
</div></footer>
</body>
</html>
`;

export const landingPage = (): string => PAGE;
