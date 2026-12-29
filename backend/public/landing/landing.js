// La portada: al elegir una planta, el visor la busca, la encuadra y aparece su ficha.
// Va en un archivo aparte porque la política de seguridad (helmet) no deja correr scripts en el HTML.

// caja: dónde está la planta en la foto (izquierda, arriba, derecha, abajo), de 0 a 1.
// foco: qué parte de la foto se conserva cuando no entra entera.
const plantas = {
  hibisco: { caja: [0.14, 0, 0.82, 0.93], foco: [0.42, 0.5] },
  lavanda: { caja: [0.17, 0.23, 0.69, 0.78], foco: [0.36, 0.5] },
  monstera: { caja: [0.05, 0.3, 0.84, 0.9], foco: [0.4, 0.62] },
};

const escena = document.querySelector('#escena');
const visor = document.querySelector('#visor');
const ficha = document.querySelector('#ficha');
const botones = document.querySelectorAll('.elegir button');
let actual = document.documentElement.dataset.planta; // la que eligió landing-page.ts
let espera;

function encuadrar(abierto) {
  const foto = escena.querySelector(`.foto[data-p=${actual}]`);
  const { caja, foco } = plantas[actual];
  const ancho = escena.clientWidth;
  const alto = escena.clientHeight;
  foto.style.objectPosition = `${foco[0] * 100}% ${foco[1] * 100}%`;

  // las medidas salen de los atributos, así no hay que esperar a que baje la foto
  const fotoAncho = Number(foto.getAttribute('width'));
  const fotoAlto = Number(foto.getAttribute('height'));
  const escala = Math.max(ancho / fotoAncho, alto / fotoAlto);
  const w = fotoAncho * escala;
  const h = fotoAlto * escala;
  const x = (ancho - w) * foco[0];
  const y = (alto - h) * foco[1];

  const margen = 20;
  const libreArriba = margen + (ancho < 600 ? 70 : 90); // las fotos redondas
  let izquierda = margen;
  let arriba = libreArriba;
  let derecha = ancho - margen;
  let abajo = alto - margen;
  if (!abierto) {
    izquierda = Math.max(margen, x + caja[0] * w);
    arriba = Math.max(libreArriba, y + caja[1] * h);
    derecha = Math.min(derecha, x + caja[2] * w);
    abajo = Math.min(ficha.offsetTop - 16, y + caja[3] * h);
  }
  Object.assign(visor.style, {
    left: `${izquierda}px`,
    top: `${arriba}px`,
    width: `${derecha - izquierda}px`,
    height: `${abajo - arriba}px`,
  });
}

function mostrar(planta) {
  actual = planta;
  clearTimeout(espera);
  escena.classList.add('buscando');
  document.documentElement.dataset.planta = planta;
  escena
    .querySelectorAll('.foto')
    .forEach((foto) => foto.classList.toggle('ve', foto.dataset.p === planta));
  botones.forEach((boton) =>
    boton.setAttribute('aria-pressed', String(boton.dataset.p === planta)),
  );
  encuadrar(true);
  espera = setTimeout(() => {
    // primero los datos: el visor termina justo arriba de la ficha, que cambia de alto
    ficha
      .querySelectorAll('[data-p]')
      .forEach((datos) => (datos.hidden = datos.dataset.p !== planta));
    encuadrar(false);
    espera = setTimeout(() => escena.classList.remove('buscando'), 650);
  }, 350);
}

document.documentElement.classList.add('js');
botones.forEach((boton) =>
  boton.addEventListener('click', () => mostrar(boton.dataset.p)),
);
addEventListener('resize', () => encuadrar(false));
mostrar(actual);
