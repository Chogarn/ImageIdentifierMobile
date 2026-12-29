// Si cambia lo que se guarda o a quién se le manda algo, actualizar el texto y la fecha.
const UPDATED = '29 de diciembre de 2026';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

interface Contact {
  name?: string;
  email?: string;
}

function contactHtml({ name, email }: Contact): string {
  const owner = name
    ? ` El responsable de tus datos es ${escapeHtml(name)}.`
    : '';
  const write = email
    ? `Contacto: <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>.`
    : 'Para cualquier consulta, escribile a quien te pasó la app.';
  return `Plant Identifier es un proyecto personal, sin fines comerciales.${owner} ${write}`;
}

export function privacyPage(contact: Contact): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacidad · Plant Identifier</title>
<style>
  body { margin: 0 auto; max-width: 40rem; padding: 24px 20px 48px; background: #fff;
    color: #1b2b14; font: 16px/1.6 system-ui, sans-serif; }
  h1 { margin: 0; color: #3b6d11; font-size: 1.6rem; line-height: 1.25; }
  h2 { margin: 2rem 0 .5rem; font-size: 1.15rem; }
  p, ul { margin: .5rem 0; }
  ul { padding-left: 1.25rem; }
  li { margin: .4rem 0; }
  a { color: #3b6d11; overflow-wrap: anywhere; }
  .date { color: #5f6b57; font-size: .9rem; }
</style>
</head>
<body>
<h1>Privacidad de Plant Identifier</h1>
<p class="date">Actualizado el ${UPDATED}</p>

<h2>Quién es responsable</h2>
<p>${contactHtml(contact)}</p>

<h2>Qué guardamos</h2>
<ul>
  <li>Tu nombre, apellido, nombre de usuario y correo, y tu teléfono si lo ponés.</li>
  <li>Tu contraseña, transformada de modo que nadie puede leerla.</li>
  <li>Las fotos que subís, los resultados, y tus apodos, notas y favoritas.</li>
  <li>Tu jardín: plantas, riegos y horarios de aviso.</li>
  <li>El lugar de cada identificación, solo si das permiso de ubicación. Podés quitarlo en los ajustes del celular.</li>
</ul>

<h2>Para qué</h2>
<p>Para darte el servicio que pedís al crear la cuenta. La ubicación se usa solo con tu permiso, para mostrarte el mapa. No hay publicidad ni seguimiento, y no vendemos tus datos.</p>
<p>Para frenar abusos contamos los intentos de acceso y los correos pedidos. Guardamos una huella cifrada de tu correo o dirección IP, que deja de usarse como mucho a las 24 horas y se borra con el siguiente intento de cualquier persona.</p>

<h2>Quién más interviene</h2>
<ul>
  <li><strong>Pl@ntNet</strong> (alojado en Francia) recibe la foto para reconocer la planta. No recibe tu nombre, correo ni ubicación. Declara que no guarda las fotos ni entrena con ellas.</li>
  <li><strong>Cloudflare</strong> recibe la foto y escribe la ficha con inteligencia artificial. Declara que no conserva ese contenido después de responder ni entrena con él.</li>
  <li><strong>Vercel</strong> (servidor) y <strong>Neon</strong> (base de datos) alojan la app en Fráncfort. Pueden registrar datos técnicos, como tu dirección IP.</li>
  <li><strong>Gmail</strong>, de Google, envía los correos con los códigos. Por ahora salen de la cuenta de otro proyecto del mismo responsable, un gestor de gastos, así que podés ver ese remitente.</li>
  <li><strong>GitHub</strong> entrega el archivo para instalar la app. Si lo descargás, recibe tu dirección IP.</li>
  <li><strong>OpenStreetMap</strong> y <strong>jsDelivr</strong> entregan el mapa. Reciben tu dirección IP, y OpenStreetMap también la zona que estás mirando.</li>
</ul>
<p>Cloudflare, Vercel, Neon, Google y GitHub son empresas de Estados Unidos, así que parte de los datos puede tratarse fuera de la Unión Europea.</p>

<h2>Quién puede ver lo tuyo</h2>
<p>Los demás usuarios no. Quien administra la app tiene acceso técnico a la base de datos, incluidas las fotos. Evitá que aparezcan personas o documentos.</p>

<h2>Cuánto tiempo</h2>
<ul>
  <li>Guardamos tus datos mientras tengas la cuenta.</li>
  <li>Si borrás una planta, se borran sus fotos, textos, notas y ubicación. Queda solo el registro de que hiciste la consulta, para el límite diario.</li>
  <li>Si borrás la cuenta desde <em>Mi perfil</em>, se borra todo. Queda un registro anónimo de cuántas consultas se hicieron.</li>
  <li>Lo borrado puede seguir unas 6 horas en el historial de la base de datos.</li>
  <li>Las cuentas sin confirmar se eliminan pasados 7 días, con el siguiente registro de cualquier persona.</li>
</ul>

<h2>Tus derechos</h2>
<p>Podés pedir acceder a tus datos, corregirlos, borrarlos, recibir una copia, limitar su uso u oponerte, escribiendo al contacto de arriba. También podés reclamar ante la autoridad de protección de datos de tu país (en España, la <a href="https://www.aepd.es">AEPD</a>).</p>

<h2>Edad</h2>
<p>Tenés que tener al menos 14 años, o la edad mínima que pida tu país si es mayor.</p>

<h2>Sobre los resultados</h2>
<p>La inteligencia artificial puede equivocarse. No comas una planta ni la des por inofensiva basándote en la app.</p>
</body>
</html>
`;
}
