# 🌿 Plant Identifier

[![CI](https://github.com/Chogarn/PlantIdentifier/actions/workflows/ci.yml/badge.svg)](https://github.com/Chogarn/PlantIdentifier/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo_SDK_57-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-20232A?logo=react&logoColor=61DAFB)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Pl@ntNet](https://img.shields.io/badge/Pl@ntNet-7AB55C)
![Cloudflare Workers AI](https://img.shields.io/badge/Workers_AI_(Gemma_4)-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

App mobile para **identificar plantas con una foto**, usando [Pl@ntNet](https://plantnet.org/) para reconocer la especie y un modelo de IA abierto (Gemma 4) para escribir la ficha. Además de decirte qué es, te da una ficha con cuidados, origen y toxicidad. Y si una planta se ve mal, podés sacarle una foto de cerca para obtener un **diagnóstico de salud** con causa y tratamiento.

Proyecto full-stack personal: app en **Expo / React Native** y API en **NestJS** con **PostgreSQL**, publicada en Vercel y Neon.

**[Descargala para Android](https://plant-identifier-two-gules.vercel.app)** (gratis, Android 7 o posterior).

## Capturas

| Inicio | Ficha | Diagnóstico | Colección | Mapa |
|---|---|---|---|---|
| ![Inicio](docs/screenshots/inicio.png) | ![Ficha](docs/screenshots/ficha.png) | ![Diagnóstico](docs/screenshots/diagnostico.png) | ![Colección](docs/screenshots/coleccion.png) | ![Mapa](docs/screenshots/mapa.png) |

<sub>Datos de ejemplo. Fotos de Wikimedia Commons, recortadas por la app: [lavanda](https://commons.wikimedia.org/wiki/File:Lavandula_angustifolia_%28English_lavender%29_%28SaatPilot%29.jpg) de Steffen Bauer ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), [hibisco](https://commons.wikimedia.org/wiki/File:Starr_080716-9289_Hibiscus_rosa-sinensis.jpg) de Forest & Kim Starr ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), [hoja amarilla](https://commons.wikimedia.org/wiki/File:Starr-190305-0249-Ipomoea_pes_caprae_subsp_brasiliensis-with_Cercospora_Leaf_Spot_on_leaves-Waihee_Coastal_Preserve-Maui_%2848296061741%29.jpg) de Forest & Kim Starr ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), [hoja del diagnóstico](https://commons.wikimedia.org/wiki/File:Starr-130915-1581-Ipomoea_pes_caprae_subsp_brasiliensis-leaf_with_Cercospora_leaf_spot-West_Coast-Laysan_%2825132105951%29.jpg) de Forest & Kim Starr ([CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/)) y [costilla de Adán](https://commons.wikimedia.org/wiki/File:Monstera_deliciosa_at_Accademia_del_Bello_%28Elba%29.jpg) de Westernelba (CC0). Mapa: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).</sub>

## Funcionalidades

- **Identificación por foto**: con la cámara propia de la app o desde la galería. Pl@ntNet reconoce la especie, y la app muestra nombre común, nombre científico, familia, descripción y qué tan segura está (confianza alta, media o baja). Con confianza baja la ficha dice "Podría ser…", muestra las otras opciones y ofrece probar con otra foto.
- **¿No es esta?**: junto con la especie principal vienen hasta 2 especies parecidas y cómo distinguirlas. Si elegís otra, pasa a ser la principal y se pide su ficha (si ya estaba pedida, no se vuelve a llamar a la IA).
- **Ficha de la planta**, escrita por Gemma a partir de la foto y la especie: salud según la foto, origen, cuidados (riego, luz, temperatura) y toxicidad. Solo dice que una planta no es tóxica si está verificada en una lista propia.
- **Solo plantas**: antes también reconocía animales. Se sacó porque ninguna opción gratis era lo bastante confiable para decir si un animal es peligroso.
- **Diagnóstico de plantas**: con una segunda foto de la parte afectada, devuelve el problema, la causa probable, el tratamiento y la urgencia. Queda guardado en la ficha.
- **Colección personal** con filtros (todas / favoritas / mi jardín / tóxicas) y las fotos originales, como lista o en un **mapa** (OpenStreetMap): cada identificación guarda dónde la hiciste si le das permiso de ubicación a la app.
- **Mi jardín**: marcás las plantas que tenés en casa y la app te recuerda regarlas con notificaciones locales. La frecuencia de riego sugerida viene con la ficha.
- **Cuentas de usuario** con JWT. El correo se confirma con un código de 6 números, y con otro se recupera la contraseña. Cada usuario ve solo lo suyo, edita su perfil, cambia la contraseña y puede borrar la cuenta con todos sus datos y fotos.

## Arquitectura

```mermaid
flowchart LR
    M["📱 App mobile<br/>Expo / React Native"] -->|"REST + JWT<br/>multipart (fotos)"| B
    B["⚙️ API<br/>NestJS"] --> DB[("PostgreSQL<br/>TypeORM")]
    B -->|"foto"| P["🌿 Pl@ntNet<br/>qué especie es"]
    B -->|"foto + prompt<br/>+ JSON schema"| G["✨ Gemma 4<br/>Cloudflare Workers AI<br/>ficha y diagnóstico"]
```

```
backend/    NestJS + TypeORM + Postgres + JWT + IA       → ver backend/README.md
mobile/     Expo + React Native                         → ver mobile/README.md
```

## Decisiones técnicas

**Costo cero garantizado por código.** Pl@ntNet y Cloudflare se usan en sus planes gratis, y el backend corta *antes* de llamarlos si se acerca al límite: hay un tope diario (cuenta identificaciones, diagnósticos y cambios de especie juntos), uno por persona, una reserva para quienes usaron poco y un tope por minuto con ventana deslizante. Los topes generales quedan con margen debajo de los límites reales de los dos servicios.

**Dos IA, cada una en lo suyo.** Un modelo de lenguaje abierto se equivocaba de especie y daba porcentajes de seguridad que no servían. Por eso la especie, la confianza y las alternativas salen de Pl@ntNet, que se especializa en plantas, y Gemma solo descarta las fotos que no son de una planta y escribe los textos. El backend también puede usar Google Gemini (`AI_PROVIDER=gemini`), pero su plan gratis no se puede ofrecer a usuarios en Europa.

**La toxicidad no la decide la IA sola.** De 21 plantas que ASPCA lista como tóxicas para perros o gatos, Gemma dio por seguras 5 (entre ellas, la lavanda). Por eso el backend tiene una lista leída de las páginas de ASPCA que le gana a la IA, y lo que no está en ella nunca figura como "no es tóxica".

**Borrar no devuelve cupo.** Al borrar una planta se eliminan sus fotos, notas y ubicación, pero la fila queda vacía y oculta (`softDelete`), y el conteo diario la incluye. Así no se pueden borrar identificaciones para conseguir más llamadas a la IA. Si alguien borra su cuenta, se elimina todo y quedan solo las fechas de sus llamadas recientes, sin nada que diga de quién fueron.

**Respuestas estructuradas.** A Gemma se le pide un JSON con un *schema*, y el backend valida la respuesta (y reintenta una vez si vino mal), así que siempre trabaja con objetos con la forma esperada (enums para tipo, confianza, estado de salud, urgencia) en lugar de texto libre que haya que interpretar.

**Fotos privadas.** Las imágenes se guardan en Postgres, en una tabla aparte, y solo se sirven por endpoints autenticados que verifican que la foto sea del usuario. La app mobile las pide con el JWT en los headers.

**Fotos livianas.** La app achica cada foto a 1024 px de ancho antes de subirla. Eso hace la subida más rápida, baja la latencia de la IA y estira la cuota gratuita.

**Sesión resistente a cortes de red.** Si el servidor no responde, la app conserva el token y ofrece reintentar en vez de desloguear al usuario. Solo un `401` real cierra la sesión.

**Seguridad básica.** Contraseñas con bcrypt, cada dato filtrado por el usuario del token (nadie ve lo de otro), rate limiting global y más estricto en login, registro e IA, imágenes de 4 MB como máximo cuyo tipo se verifica por sus primeros bytes (no por lo que dice el cliente), cabeceras de seguridad con `helmet`, largos máximos en todos los campos, Postgres publicado solo en localhost, y el token guardado en almacenamiento cifrado del dispositivo (`expo-secure-store`).

## Correrlo en local

Requisitos: Node 20+, Docker y un emulador de Android (o Expo Go en un celular).

```bash
# 1. Backend
cd backend
cp .env.example .env        # completar JWT_SECRET, DB_PASSWORD y las claves de la IA
docker-compose up -d        # Postgres en el puerto 5433
npm install
npm run start:dev           # http://localhost:3002

# 2. App mobile (en otra terminal)
cd mobile
npm install
npx expo start              # y abrirla en el emulador de Android
```

La app apunta a `http://10.0.2.2:3002`, que es la dirección con la que el emulador de Android llega a tu PC. Para un celular físico, creá `mobile/.env.development.local` con `EXPO_PUBLIC_API_URL=http://<IP local de tu PC>:3002`.

Las claves de la IA son gratis y no piden tarjeta:

- `PLANTNET_API_KEY`: en [my.plantnet.org](https://my.plantnet.org/) (500 identificaciones por día).
- `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`: en [Cloudflare Workers AI](https://dash.cloudflare.com/?to=/:account/ai/workers-ai), con el plan Workers Free (al pasarse del cupo da error, no cobra).

## Tests y CI

GitHub Actions corre en cada push: lint, build y tests unitarios del backend, y chequeo de tipos de la app mobile.

```bash
cd backend && npm test
```

## Lo que aprendí

Hice este proyecto para aprender desarrollo mobile con React Native. Algunas cosas que no esperaba:

- Navegación en mobile: pestañas y stacks con Expo Router, y por qué el layout raíz tiene que ser un `Stack` para que "volver" funcione como espera el usuario.
- Cámara, galería y manejo de archivos en el dispositivo, y cómo cambian las APIs entre versiones del SDK de Expo (subir archivos con `FormData` dejó de funcionar como en la web).
- Integrar un LLM en un producto con presupuesto cero: salidas estructuradas, límites de uso y cómo evitar que se puedan saltear.

## Créditos

La identificación de especies usa la API de reconocimiento de [Pl@ntNet](https://my.plantnet.org/).

## Licencia

[MIT](LICENSE)
